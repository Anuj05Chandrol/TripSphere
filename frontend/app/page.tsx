"use client";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { ArrowDownRight,ArrowRight,CalendarDays,MapPin,Search,Star,Users } from "lucide-react";
import { api,money } from "./providers";

type Property={id:number;name:string;description:string;rating:string|null;amenities:string[];destination:string;country:string;nightly_cents:number;available_rooms:number};
type Destination={id:number;name:string;country:string;property_count:number};
const initial={q:"",start:"",end:"",guests:"2"};
export function destinationImage(city:string){
  return city==="Lisbon"?"city":city==="Kyoto"?"garden":city==="Ubud"?"resort":"room";
}
function photo(name:string){return {backgroundImage:`url(/images/${name}.jpg)`};}

export default function Home(){
  const [criteria,setCriteria]=useState(initial);
  const [applied,setApplied]=useState(initial);
  const [sort,setSort]=useState("recommended");
  const [amenity,setAmenity]=useState("");
  const [budget,setBudget]=useState("");
  const [offset,setOffset]=useState(0);
  const params=new URLSearchParams({q:applied.q,guests:applied.guests,sort,offset:String(offset),limit:"6"});
  if(amenity)params.set("amenity",amenity);
  if(budget)params.set("max_price",budget);
  if(applied.start){params.set("start",applied.start);params.set("end",applied.end);}
  const stays=useQuery({queryKey:["stays",params.toString()],queryFn:()=>api<Property[]>("/properties?"+params)});
  const destinations=useQuery({queryKey:["destinations"],queryFn:()=>api<Destination[]>("/destinations")});
  const goToStays=()=>document.getElementById("stays")?.scrollIntoView({behavior:"smooth"});
  const today=new Date().toISOString().slice(0,10);
  return <div className="frame">
    <section className="hero">
      <div className="hero-copy"><p className="eyebrow"><span/> THE STAY MAKES THE TRIP</p>
        <h1>Somewhere<br/>worth <em>going.</em></h1>
        <p>Discover characterful stays and make your next getaway yours.</p>
        <a href="#destinations" className="hero-link">Explore destinations <ArrowDownRight size={18}/></a>
      </div>
      <div className="hero-image" role="img" aria-label="A sunlit hotel terrace" />
    </section>
    <form className="search-bar" onSubmit={event=>{
      event.preventDefault();
      if(Boolean(criteria.start)!==Boolean(criteria.end)||criteria.start&&criteria.end<=criteria.start){
        const end=event.currentTarget.elements.namedItem("checkout") as HTMLInputElement;
        end.setCustomValidity("Select both dates with checkout after check-in.");end.reportValidity();return;
      }
      setApplied(criteria);setOffset(0);goToStays();
    }}>
      <label><MapPin/><span>Destination<input placeholder="Where to?" list="cities" value={criteria.q} onChange={e=>setCriteria({...criteria,q:e.target.value})}/></span></label>
      <datalist id="cities">{destinations.data?.map(d=><option key={d.id} value={d.name}/>)}</datalist>
      <label><CalendarDays/><span>Check-in<input aria-label="Check-in" type="date" min={today} value={criteria.start} onChange={e=>{
        (e.target.form?.elements.namedItem("checkout") as HTMLInputElement)?.setCustomValidity("");setCriteria({...criteria,start:e.target.value});}}/></span></label>
      <label><CalendarDays/><span>Check-out<input aria-label="Check-out" name="checkout" type="date" min={criteria.start||today} value={criteria.end} onChange={e=>{
        e.target.setCustomValidity("");setCriteria({...criteria,end:e.target.value});}}/></span></label>
      <label><Users/><span>Guests<select value={criteria.guests} onChange={e=>setCriteria({...criteria,guests:e.target.value})}>
        {Array.from({length:12},(_,i)=><option key={i} value={i+1}>{i+1} {i===0?"guest":"guests"}</option>)}</select></span></label>
      <button className="button"><Search size={18}/> Find stays</button>
    </form>
    <section id="destinations" className="section">
      <div className="section-heading"><div><p className="eyebrow">FIND YOUR NEXT GETAWAY</p><h2>Places to explore</h2></div><a href="#stays" className="subtle-link">Browse stays <ArrowRight size={17}/></a></div>
      {destinations.isPending&&<p role="status">Loading destinations…</p>}
      {destinations.isError&&<p role="alert" className="alert">{destinations.error.message}</p>}
      <div className="destination-grid">{destinations.data?.filter(d=>["Lisbon","Kyoto","Ubud"].includes(d.name)).sort((a,b)=>["Lisbon","Kyoto","Ubud"].indexOf(a.name)-["Lisbon","Kyoto","Ubud"].indexOf(b.name)).map(d=>
        <button key={d.id} className="destination-card" style={photo(destinationImage(d.name))} onClick={()=>{
          const next={...criteria,q:d.name};setCriteria(next);setApplied(next);setOffset(0);goToStays();
        }}><div><span>{d.country}</span><strong>{d.name}</strong></div><ArrowRight/></button>)}</div>
      <div className="destination-links">{destinations.data?.filter(d=>!["Lisbon","Kyoto","Ubud"].includes(d.name)).map(d=><button key={d.id} onClick={()=>{
        const next={...criteria,q:d.name};setCriteria(next);setApplied(next);setOffset(0);goToStays();
      }}>{d.name}</button>)}</div>
    </section>
    <section className="section" id="stays"><div className="section-heading"><div><p className="eyebrow">THE TRIPSPHERE COLLECTION</p>
      <h2>{applied.q?`Stays in ${applied.q}`:"Discover stays"}</h2></div></div>
      <div className="filters"><label>Sort<select value={sort} onChange={e=>{setSort(e.target.value);setOffset(0);}}>
        <option value="recommended">Recommended</option><option value="price">Lowest base rate</option><option value="rating">Highest demo rating</option>
      </select></label><label>Amenities<select value={amenity} onChange={e=>{setAmenity(e.target.value);setOffset(0);}}>
        <option value="">All amenities</option>{["Wi-Fi","Breakfast","Pool","Terrace"].map(a=><option key={a}>{a}</option>)}
      </select></label><label>Max nightly rate<select value={budget} onChange={e=>{setBudget(e.target.value);setOffset(0);}}>
        <option value="">Any price</option>{[125,150,200,300].map(a=><option key={a} value={a}>${a}</option>)}
      </select></label></div>
      {stays.isPending&&<p role="status">Finding stays…</p>}
      {stays.isError&&<p className="alert" role="alert">{stays.error.message} <button className="text-button" onClick={()=>stays.refetch()}>Retry</button></p>}
      {stays.data?.length===0&&<p className="panel">No stays match these filters. Try another destination, date range, or price.</p>}
      <div className="stay-grid">{stays.data?.map(p=><article key={p.id} className="stay-card">
        <Link href={`/properties/${p.id}?${new URLSearchParams({start:applied.start,end:applied.end,guests:applied.guests})}`} className="stay-photo" aria-label={`View ${p.name}`} style={photo(destinationImage(p.destination))}/>
        <div className="stay-content"><p className="place">{p.destination}, {p.country}</p><h3><Link href={`/properties/${p.id}?${new URLSearchParams({start:applied.start,end:applied.end,guests:applied.guests})}`}>{p.name}</Link></h3>
          <p>{p.amenities.join(" · ")}</p><div className="stay-meta"><span><strong>{money(p.nightly_cents)}</strong> / night</span>
          {p.rating&&<span title="Synthetic demo rating"><Star size={15}/> {p.rating}</span>}</div></div>
      </article>)}</div>
      {(offset>0||stays.data?.length===6)&&<div className="pagination"><button className="button outline" disabled={!offset} onClick={()=>{setOffset(offset-6);goToStays();}}>Previous</button>
        <span>Page {offset/6+1}</span><button className="button outline" disabled={stays.data?.length!==6} onClick={()=>{setOffset(offset+6);goToStays();}}>Next</button></div>}
    </section>
  </div>;
}
