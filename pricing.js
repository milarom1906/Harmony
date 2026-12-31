/* Harmony Pricing Engine — one shared module used by the website quote form and the manager calculator.
   All numbers come from prices.json. Usage: Harmony.price(cfg, state) */
(function(root){
  function ceilBaths(b){return Math.max(1,Math.ceil((+b||1)*2)/2)}
  function rowFor(rows,beds,baths){
    var best=null,bb=-1;
    Object.keys(rows).forEach(function(k){
      var p=k.split('/'),b=+p[0],ba=+p[1];
      if(b!==beds)return;
      if(ba===baths){best=k;bb=1e9}
      else if(bb!==1e9){
        if(ba<baths&&ba>bb){best=k;bb=ba}
      }
    });
    if(!best){ /* baths lower than any row: use smallest row for that bed count */
      var min=1e9;Object.keys(rows).forEach(function(k){var p=k.split('/');if(+p[0]===beds&&+p[1]<min){min=+p[1];best=k}});
    }
    return best?{key:best,baths:+best.split('/')[1],row:rows[best]}:null;
  }
  function bucket(cfg,id){for(var i=0;i<cfg.sqft_buckets.length;i++)if(cfg.sqft_buckets[i].id===id)return cfg.sqft_buckets[i];return null}
  function money(n){return Math.round(n*100)/100}
  /* s = {service:'standard|deep|move|airbnb|office', beds:0..6, baths:1..6, sqft:bucketId|'unsure'|'over',
          officeLevel:'standard|deep', officeSqft:number, extras:{key:qty}, first:true} */
  function price(cfg,s){
    var out={lines:[],subtotal:0,discount:0,total:0,custom:false,from:false,reasons:[],included:[]};
    var svc=s.service,line=function(l,a,k){out.lines.push({label:l,amount:a,kind:k||''});out.subtotal+=a};
    if(svc==='office'){
      if(!s.officeSqft||s.officeSqft==='over'){out.custom=true;out.reasons.push('Offices over '+cfg.office.sizes[cfg.office.sizes.length-1].toLocaleString()+' sq ft are quoted individually');return out}
      var lv=cfg.office[s.officeLevel||'standard'],sf=+s.officeSqft;
      line((s.officeLevel==='deep'?'Deep':'Standard')+' office cleaning · up to '+sf.toLocaleString()+' sq ft',Math.max(lv.min,money(lv.per_sqft*sf)));
    } else {
      var beds=+s.beds,baths=ceilBaths(s.baths),c=cfg.custom_quote_over;
      if(beds>c.bedrooms||baths>c.bathrooms||s.sqft==='over'){out.custom=true;out.reasons.push('Larger homes are quoted individually after a quick look');return out}
      var tbl=svc==='airbnb'?cfg.airbnb:cfg.residential;
      var fee=svc==='airbnb'?tbl.extra_bath:tbl.extra_bath[svc];
      var rate=svc==='airbnb'?tbl.sqft_per_100:tbl.sqft_per_100[svc];
      var lastSub=0,sq=cfg.sqft_surcharge,minP=svc==='airbnb'?tbl.min:(tbl.min||{})[svc];
      if(s.sqft==='unsure')out.from=true;
      var bk=s.sqft==='unsure'?null:bucket(cfg,s.sqft);
      function calc(bd){
        var r=rowFor(tbl.rows,bd,baths);if(!r)return null;
        var base=svc==='airbnb'?r.row.price:r.row[svc],extraB=Math.max(0,baths-r.baths),sur=0;
        var sub=base+extraB*fee;lastSub=sub;
        if(bk&&bk.mid>r.row.sqft){
          if(sq)sur=money(Math.ceil((bk.mid-r.row.sqft)/sq.step_sqft)*sub*sq.percent/100);
          else sur=Math.ceil((bk.mid-r.row.sqft)/100)*rate;
        }
        return Math.max(minP||0,sub+sur);
      }
      var best=calc(beds),bestSub=lastSub;
      if(best==null){out.custom=true;out.reasons.push('We\'ll price this one individually');return out}
      /* a smaller home is never priced above a bigger one (e.g. a studio never costs more than a 1-bedroom) */
      for(var bd=beds+1;bd<=c.bedrooms;bd++){var alt=calc(bd);if(alt!=null&&alt<best){best=alt;bestSub=lastSub}}
      var name={standard:'Standard Cleaning',deep:'Deep Cleaning',move:'Move In / Out Cleaning',airbnb:'Airbnb Turnover'}[svc];
      var fl=Math.max(1,Math.floor(+s.floors||1));
      line(name+' · '+(beds===0?'Studio':beds+' bed')+' / '+baths+' bath',best);
      if(fl>1&&cfg.floor_surcharge_percent)line('Additional floor'+(fl>2?'s ('+(fl-1)+')':'')+' (+'+cfg.floor_surcharge_percent+'% each)',money(bestSub*(fl-1)*cfg.floor_surcharge_percent/100),'extra');
      if(svc==='deep'&&s.heavy&&cfg.heavy_percent){line('Heavy buildup surcharge',Math.round(best*cfg.heavy_percent/100/5)*5,'extra')}
      if(svc==='airbnb')out.included.push('Laundry');
    }
    var ex=cfg.extras;
    Object.keys(s.extras||{}).forEach(function(k){
      var e=ex[k],q=+s.extras[k];if(!e||!q)return;
      if(e.included_in&&e.included_in.indexOf(svc)>-1){out.included.push(e.label);return}
      if(e.min_qty&&q<e.min_qty)q=e.min_qty;
      if(e.from)out.from=true;
      line(e.label+(e.from?' (from)':'')+(e.qty?' × '+q+(e.unit&&e.unit!=='each'?' '+e.unit+(q>1&&e.unit!=='hour'?'s':q>1?'s':''):''):''),e.price*q,'extra');
    });
    if(s.clutter==='pickup'&&cfg.clutter&&svc!=='office'){var cp=clutterPrice(cfg,s.sqft);if(cp!=null)line('Clutter pickup',cp,'extra')}
    out.subtotal=money(out.subtotal);
    var sub=out.subtotal,firstD=(s.first!==false&&cfg.first_clean_discount_percent)?money(sub*cfg.first_clean_discount_percent/100):0,promoD=0;
    out.promo=null;
    if(s.promo){
      var pr=s.promo;
      if(pr.min_order&&sub<pr.min_order){out.promo={code:pr.code,amount:0,reason:'min',min:pr.min_order}}
      else{
        promoD=pr.type==='percent'?money(sub*Math.min(100,pr.value)/100):Math.min(+pr.value,sub);
        if(pr.stack){promoD=Math.min(promoD,money(sub-firstD));out.promo={code:pr.code,amount:promoD,label:pr.label||''}}
        else if(promoD>firstD){firstD=0;out.promo={code:pr.code,amount:promoD,label:pr.label||'',replaced:true}}
        else{out.promo={code:pr.code,amount:0,reason:'better'};promoD=0}
      }
    }
    out.discount=firstD;out.promoDiscount=promoD;
    out.total=money(Math.max(0,sub-firstD-promoD));
    return out;
  }
  function clutterPrice(cfg,sqft){
    var c=cfg.clutter;if(!c)return null;var sf;
    if(sqft==='unsure'||!sqft)sf=1500;else{var b=bucket(cfg,sqft);sf=b?b.mid:(+sqft||1500)}
    var steps=Math.max(1,Math.ceil(sf/c.first_sqft));
    return c.first_price+(steps-1)*c.per_extra_price;
  }
  root.Harmony={price:price,rowFor:rowFor,clutterPrice:clutterPrice};
  if(typeof module!=='undefined')module.exports=root.Harmony;
})(typeof window!=='undefined'?window:globalThis);
