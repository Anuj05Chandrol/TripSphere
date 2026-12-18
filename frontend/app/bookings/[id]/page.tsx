"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api,money,post,useSession } from "../../providers";
export type Booking={id:string;state:string;property:string;room:string;start:string;end:string;guest_name:string;
  guests:number;guest_names:string[];expires_at:string;amount_cents:number;payment_status:string|null;refund_cents:number|null;user_id:string};
export default function BookingPage(){
  const {id}=useParams<{id:string}>();
  const {session,loading}=useSession();
  const [message,setMessage]=useState("");
  const [busy,setBusy]=useState(false);
  const [confirm,setConfirm]=useState(false);
  const token=session?.accessToken;
  const result=useQuery({queryKey:["booking",id,token],queryFn:()=>api<Booking>("/bookings/"+id,{},token),enabled:!!token});
  const audit=useQuery({queryKey:["audit",id,token],queryFn:()=>api<{action:string;created_at:string}[]>(`/bookings/${id}/audit`,{},token),enabled:!!result.data});
  const booking=result.data;
  const awaiting=booking&&["HOLD","PENDING_PAYMENT"].includes(booking.state);
  const expired=awaiting&&Date.parse(booking.expires_at)<=Date.now();
  async function operation(action:string,body?:unknown){
    setBusy(true);setMessage("");
    try{await api(`/bookings/${id}/${action}`,post(body??{}),token);setConfirm(false);}
    catch(err){setMessage((err as Error).message);}
    finally{await result.refetch();await audit.refetch();setBusy(false);}
  }
  return <section className="frame inner"><Link className="subtle-link" href="/dashboard">Back to workspace</Link>
    <h1>{booking?.state==="CONFIRMED"?"Booking confirmed":"Reservation"}</h1>
    {!loading&&!session&&<Link className="button" href="/login">Sign in to view booking</Link>}
    {token&&result.isPending&&<p role="status">Loading reservation…</p>}
    {result.isError&&<p role="alert" className="alert">{result.error.message}</p>}
    {booking&&<><div className="panel"><h2>{booking.property}</h2><p>{booking.room} · {booking.start} to {booking.end}</p>
      <p>{booking.guest_name} · {booking.guests} guests</p><p>Reference <code>{booking.id}</code></p>
      {booking.guest_names?.length>1&&<p>Additional guests · {booking.guest_names.slice(1).join(", ")}</p>}
      <p>Status <strong>{expired?"HOLD EXPIRED":booking.state.replaceAll("_"," ")}</strong> · Total <strong>{money(booking.amount_cents)}</strong></p>
      {booking.payment_status&&<p>Sandbox payment {booking.payment_status}</p>}
      {booking.refund_cents!==null&&<p>Refund confirmed · {money(booking.refund_cents)}</p>}
      {awaiting&&!expired&&<p>Hold expires {new Date(booking.expires_at).toLocaleString()}.</p>}
      {message&&<p role="alert" className="alert">{message}</p>}
      {awaiting&&!expired&&booking.user_id===session?.user.id&&<form className="actions" onSubmit={e=>{
        e.preventDefault();void operation("payment",{mode:new FormData(e.currentTarget).get("mode")});
      }}><label className="field">Sandbox outcome<select name="mode"><option value="success">Successful payment</option><option value="decline">Declined</option>
        <option value="pending">Pending</option><option value="timeout">Timeout</option><option value="duplicate">Duplicate callback</option><option value="failed_callback">Failed callback</option>
      </select></label><button disabled={busy} className="button">Run sandbox payment</button></form>}
      {!expired&&(awaiting||booking.state==="CONFIRMED")&&session?.user.role!=="manager"&&
        (confirm?<div className="actions" role="group" aria-label="Confirm cancellation"><p>Cancel this reservation under its rate plan terms?</p>
          <button className="button" disabled={busy} onClick={()=>operation("cancel")}>Confirm cancellation</button>
          <button className="button outline" disabled={busy} onClick={()=>setConfirm(false)}>Keep reservation</button></div>:
          <button className="button outline" onClick={()=>setConfirm(true)}>Cancel reservation</button>)}
    </div><div className="panel"><h2>Booking history</h2>{audit.data?.map((a,i)=><p key={i}>{a.action.replaceAll("_"," ")} · {new Date(a.created_at).toLocaleString()}</p>)}</div></>}
  </section>;
}
