"use client";
import Link from "next/link";
import { useParams,useRouter } from "next/navigation";
import { useEffect,useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft,MapPin,Star } from "lucide-react";
import { api,money,post,useSession } from "../../providers";
type Plan={id:number;name:string;discount_percent:number;cancellation_percent:number};
type Room={id:number;name:string;capacity:number;base_cents:number;plans:Plan[]};
type Property={name:string;description:string;rating:string|null;destination:string;country:string;amenities:string[];rooms:Room[]};
type Availability={id:number;available:number};
type CalendarNight={night:string;room_type_id:number;name:string;available:number};
export default function PropertyPage(){
  const {id}=useParams<{id:string}>();
  const router=useRouter();
  const {session}=useSession();
  const [start,setStart]=useState("");
  const [end,setEnd]=useState("");
  const [guests,setGuests]=useState(2);
  const [selected,setSelected]=useState<{room:Room;plan:Plan}|null>(null);
  const [key,setKey]=useState("");
  const [error,setError]=useState("");
  const [pending,setPending]=useState(false);
  const [showCalendar,setShowCalendar]=useState(false);
  useEffect(()=>{
    const qs=new URLSearchParams(location.search);
    setStart(qs.get("start")??"");setEnd(qs.get("end")??"");setGuests(Number(qs.get("guests"))||2);
  },[]);
  const details=useQuery({queryKey:["property",id],queryFn:()=>api<Property>("/properties/"+id)});
  const availability=useQuery({queryKey:["availability",id,start,end],
    queryFn:()=>api<Availability[]>(`/properties/${id}/availability?${new URLSearchParams({start,end})}`),
    enabled:Boolean(start&&end&&end>start)});
  const property=details.data;
  const today=new Date().toISOString().slice(0,10);
  const calendar=useQuery({queryKey:["availability-calendar",id,start||today],enabled:showCalendar,
    queryFn:()=>api<CalendarNight[]>(`/properties/${id}/calendar?start=${encodeURIComponent(start||today)}&days=14`)});
  return <section className="frame inner"><Link href="/#stays" className="subtle-link"><ArrowLeft size={16}/> All stays</Link>
    {details.isPending&&<p role="status">Loading property…</p>}
    {details.isError&&<p className="alert" role="alert">{details.error.message}</p>}
    {property&&<><p className="eyebrow"><MapPin size={14}/>{property.destination}, {property.country}</p>
      <h1>{property.name}</h1><p className="lead">{property.description}</p>
      <div className="actions">{property.amenities.map(a=><span className="chip" key={a}>{a}</span>)}
        {property.rating&&<span className="chip"><Star size={13} className="inline"/> {property.rating} synthetic rating</span>}</div>
      <div className="property-hero" role="img" aria-label="Illustrative hotel room"/>
      <section className="panel"><h2>Compare rooms</h2><div className="form-grid">
        <label className="field">Check-in<input type="date" min={today} value={start} onChange={e=>{setStart(e.target.value);setSelected(null);}}/></label>
        <label className="field">Check-out<input type="date" min={start||today} value={end} onChange={e=>{setEnd(e.target.value);setSelected(null);}}/></label>
        <label className="field">Guests<input type="number" min="1" max="12" value={guests} onChange={e=>{setGuests(Number(e.target.value));setSelected(null);}}/></label>
      </div>
      {availability.isFetching&&<p role="status">Checking inventory…</p>}
      {availability.isError&&<p className="alert" role="alert">{availability.error.message}</p>}
      {start&&end&&end<=start&&<p role="alert" className="alert">Check-out must be after check-in.</p>}
      <button className="button outline" aria-expanded={showCalendar} onClick={()=>setShowCalendar(!showCalendar)}>
        {showCalendar?"Hide availability calendar":"View availability calendar"}
      </button>
      {showCalendar&&<div className="table-wrap">
        {calendar.isPending&&<p role="status">Checking nightly availability…</p>}
        {calendar.isError&&<p className="alert" role="alert">{calendar.error.message}</p>}
        {calendar.data&&<table><caption className="text-left">Available rooms per night from {start||today}</caption>
          <thead><tr><th scope="col">Night</th>{property.rooms.map(room=><th key={room.id} scope="col">{room.name}</th>)}</tr></thead>
          <tbody>{Array.from(new Set(calendar.data.map(item=>item.night))).map(night=><tr key={night}>
            <th scope="row"><time dateTime={night}>{night}</time></th>
            {property.rooms.map(room=><td key={room.id}>{calendar.data.find(item=>item.night===night&&item.room_type_id===room.id)?.available??0}</td>)}
          </tr>)}</tbody></table>}
      </div>}
      {property.rooms.map(room=>{
        const available=availability.data?.find(a=>a.id===room.id)?.available;
        return <article key={room.id} className="panel"><h3>{room.name}</h3><p>Up to {room.capacity} guests · From {money(room.base_cents)} / night
          {available!==undefined&&` · ${available} available`}</p>
          {room.plans.map(plan=><div key={plan.id} className="room-row"><div><strong>{plan.name}</strong><div>{plan.discount_percent}% base discount · {plan.cancellation_percent}% cancellation fee</div></div>
            <button className="button outline" disabled={!available||guests>room.capacity||guests<1}
              onClick={()=>{setSelected({room,plan});setKey(crypto.randomUUID());setError("");}}>{selected?.plan.id===plan.id?"Selected":"Select rate"}</button></div>)}</article>;
      })}</section>
      {selected&&<section className="panel"><h2>Checkout</h2><p>{selected.room.name} · {selected.plan.name} · {start} to {end}</p>
        {!session?<p><Link href={"/login?"+new URLSearchParams({next:`/properties/${id}?${new URLSearchParams({start,end,guests:String(guests)})}`})} className="button">Sign in to reserve</Link></p>:session.user.role!=="traveler"?<p>Use a traveler account to reserve this stay.</p>:
          <form onSubmit={async e=>{
            e.preventDefault();const data=new FormData(e.currentTarget);setPending(true);setError("");
            try{
              const companionNames=data.getAll("companions").map(String).map(name=>name.trim()).filter(Boolean);
              const result=await api<{id:string}>("/holds",{...post({start,end,guests,planId:selected.plan.id,guestName:data.get("guest"),companionNames,promo:data.get("promo")||undefined}),
                headers:{"Idempotency-Key":key}},session.accessToken);
              router.push("/bookings/"+result.id);
            }catch(err){setError((err as Error).message);}finally{setPending(false);}
          }}><div className="form-grid">
            <label className="field">Lead guest<input name="guest" required minLength={2} maxLength={100} defaultValue={session.user.name}/></label>
            {Array.from({length:Math.max(0,guests-1)},(_,index)=><label className="field" key={index}>
              Guest {index+2} (optional)<input name="companions" minLength={2} maxLength={100}/>
            </label>)}
            <label className="field">Promotion code<input name="promo" maxLength={30}/></label>
          </div>{error&&<p className="alert" role="alert">{error}</p>}<button className="button" disabled={pending}>{pending?"Holding room…":"Hold room and review total"}</button></form>}
      </section>}</>}
  </section>;
}
