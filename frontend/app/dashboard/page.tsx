"use client";
import Link from "next/link";
import { useState } from "react";
import { useQuery,useQueryClient } from "@tanstack/react-query";
import { Bar,BarChart,CartesianGrid,ResponsiveContainer,Tooltip,XAxis,YAxis } from "recharts";
import { api,money,post,useSession } from "../providers";
import type { Booking } from "../bookings/[id]/page";
type RecordRow=Record<string,unknown>;
type Field={name:string;label:string;type?:string;options?:string[];numeric?:boolean;value?:string};
const roleTabs={
 traveler:["Overview","Bookings","Itinerary","Notifications","Profile"],
 manager:["Overview","Reservations","Properties","Inventory","Rate plans","Seasonal pricing","Reconciliation","Analytics"],
 support:["Overview","Booking lookup","Reservations"],
 admin:["Overview","Reservations","Properties","Users","Reconciliation","Analytics","Jobs","Audit history","Incidents"],
};
const titles={traveler:"My trips",manager:"Property workspace",support:"Booking support",admin:"Platform administration"};

function Editor({title,fields,onSubmit}:{title:string;fields:Field[];onSubmit:(v:RecordRow)=>Promise<void>}){
  const [busy,setBusy]=useState(false);
  const [status,setStatus]=useState<{text:string;ok:boolean}|null>(null);
  return <form className="panel" onSubmit={async e=>{
    e.preventDefault();const data=new FormData(e.currentTarget);setStatus(null);setBusy(true);
    try{await onSubmit(Object.fromEntries(fields.map(f=>[f.name,f.numeric?Number(data.get(f.name)):data.get(f.name)])));
      setStatus({text:"Saved",ok:true});}
    catch(err){setStatus({text:(err as Error).message,ok:false});}finally{setBusy(false);}
  }}><h3>{title}</h3><div className="form-grid">
    {fields.map(f=><label className="field" key={f.name}>{f.label}{f.options?<select name={f.name} defaultValue={f.value} required>
      {f.options.map(value=><option key={value}>{value}</option>)}</select>:f.type==="textarea"?<textarea name={f.name} defaultValue={f.value} required/>:
      <input type={f.type??(f.numeric?"number":"text")} name={f.name} defaultValue={f.value} required/>}</label>)}
  </div>{status&&<p className={status.ok?"success":"alert"} role={status.ok?"status":"alert"}>{status.text}</p>}
  <button className="button" disabled={busy}>{busy?"Saving…":"Save"}</button></form>;
}
function DataTable({rows,columns}:{rows:RecordRow[];columns:string[]}){
  if(!rows.length)return <p className="panel">No records yet.</p>;
  return <div className="table-wrap"><table><thead><tr>{columns.map(c=><th scope="col" key={c}>{c.replaceAll("_"," ")}</th>)}</tr></thead>
    <tbody>{rows.map((row,i)=><tr key={String(row.id??i)}>{columns.map(c=><td key={c}>{typeof row[c]==="object"&&row[c]!==null?JSON.stringify(row[c]):String(row[c]??"—")}</td>)}</tr>)}</tbody></table></div>;
}
const propertyFields:Field[]=[{name:"name",label:"Name"},{name:"description",label:"Description",type:"textarea"},{name:"destinationId",label:"Destination ID",numeric:true}];
const typeField:Field={name:"roomType",label:"Room type ID",numeric:true};
const kind=["double-booking","stale-inventory","payment-mismatch","cancellation-failure","provider-outage"];

export default function Dashboard(){
  const {session,setSession,loading}=useSession();
  const [tab,setTab]=useState("Overview");
  const [lookup,setLookup]=useState("");
  const [propertyId,setPropertyId]=useState("");
  const [roomType,setRoomType]=useState("");
  const [offset,setOffset]=useState(0);
  const [reconciliation,setReconciliation]=useState<RecordRow|null>(null);
  const [editingEntry,setEditingEntry]=useState("");
  const [removingEntry,setRemovingEntry]=useState(false);
  const [itineraryError,setItineraryError]=useState("");
  const client=useQueryClient();
  const user=session?.user;
  const token=session?.accessToken;
  const path:Record<string,string>={Overview:"/bookings",Bookings:"/bookings",Reservations:"/bookings",
    Itinerary:"/itinerary",Notifications:"/notifications",Properties:"/manage/properties",Analytics:"/manage/analytics",
    Users:"/admin/users",Jobs:"/admin/jobs","Audit history":"/admin/audit",Incidents:"/admin/incidents"};
  const endpoint=path[tab]==="/bookings"?`/bookings?offset=${offset}`:path[tab];
  const data=useQuery({queryKey:["dashboard",token,endpoint],queryFn:()=>api<RecordRow[]>(endpoint,{},token),enabled:!!token&&!!endpoint});
  const inventory=useQuery({queryKey:["staff-inventory",token,roomType],queryFn:()=>api<RecordRow[]>(`/manage/room-types/${roomType}/inventory`,{},token),
    enabled:!!token&&!!roomType&&tab==="Inventory"});
  const selectedProperty=useQuery({queryKey:["staff-property",propertyId],queryFn:()=>api<{rooms:RecordRow[]}>(`/properties/${propertyId}`),
    enabled:!!propertyId&&tab==="Properties"});
  const destinations=useQuery({queryKey:["destinations"],queryFn:()=>api<{id:number;name:string;country:string}[]>("/destinations"),
    enabled:tab==="Properties"});
  const system=useQuery({queryKey:["health",token],queryFn:()=>api<{status:string}>("/system",{},token),enabled:user?.role==="admin"&&tab==="Overview",refetchInterval:30000});
  const destinationAnalytics=useQuery({queryKey:["destination-analytics",token],queryFn:()=>api<RecordRow[]>("/admin/destination-analytics",{},token),
    enabled:user?.role==="admin"&&tab==="Analytics"});
  async function save(url:string,value:RecordRow,method="POST"){
    await api(url,{...post(value),method},token);
    await Promise.all([client.invalidateQueries({queryKey:["dashboard"]}),client.invalidateQueries({queryKey:["staff-inventory"]}),
      client.invalidateQueries({queryKey:["staff-property"]})]);
  }
  if(loading)return <p className="frame inner" role="status">Opening workspace…</p>;
  if(!user||!session)return <div className="frame inner"><h1>Your workspace</h1><Link className="button" href="/login">Sign in</Link></div>;
  const rows=data.data??[];
  const selected=rows.find(row=>String(row.id)===propertyId);
  return <div className="frame inner"><h1>{titles[user.role]}</h1><p className="lead">Signed in as {user.name}</p>
    <div className="dashboard"><nav aria-label="Workspace">
      {roleTabs[user.role].map(item=><button key={item} aria-pressed={tab===item} onClick={()=>{setTab(item);setOffset(0);}}>{item}</button>)}
    </nav><section><h2>{tab}</h2>
      {endpoint&&data.isPending&&<p role="status">Loading records…</p>}
      {data.isError&&<p role="alert" className="alert">{data.error.message}</p>}
      {system.data&&tab==="Overview"&&<p className="success">API and search readiness · {system.data.status}</p>}
      {system.isError&&tab==="Overview"&&<p className="alert" role="alert">{system.error.message}</p>}
      {endpoint?.startsWith("/bookings")&&data.data&&<>
        {rows.length===0?<p className="panel">No reservations to display. {user.role==="traveler"&&<Link className="subtle-link" href="/#stays">Explore stays</Link>}</p>:
          (rows as unknown as Booking[]).map(b=><article className="panel room-row" key={b.id}><div><h3>{b.property}</h3><p>{b.room} · {b.start} to {b.end}</p>
            <p>{b.state.replaceAll("_"," ")} · {money(b.amount_cents)} {b.refund_cents!==null&&`· Refunded ${money(b.refund_cents)}`}</p></div>
            <Link className="button outline" href={"/bookings/"+b.id}>Open reservation</Link></article>)}
        {(offset>0||rows.length===50)&&<div className="pagination"><button className="button outline" disabled={!offset} onClick={()=>setOffset(offset-50)}>Previous</button>
          <button className="button outline" disabled={rows.length!==50} onClick={()=>setOffset(offset+50)}>Next</button></div>}</>}
      {tab==="Booking lookup"&&<form className="panel actions" onSubmit={e=>{e.preventDefault();location.assign("/bookings/"+encodeURIComponent(lookup.trim()));}}>
        <label className="field">Booking reference<input required pattern="[0-9a-fA-F-]{36}" value={lookup} onChange={e=>setLookup(e.target.value)}/></label>
        <button className="button">Look up</button></form>}
      {tab==="Itinerary"&&<>
        {rows.length===0&&<p className="panel">No itinerary entries yet.</p>}
        {rows.map(entry=>{
          const key=String(entry.id);
          return <article key={key} className="panel">
            <div className="room-row"><div><h3>{String(entry.title)}</h3><time>{String(entry.day)}</time></div>
              <button className="button outline" onClick={()=>{setEditingEntry(editingEntry===key?"":key);setRemovingEntry(false);setItineraryError("");}}>
                {editingEntry===key?"Close editor":"Edit entry"}</button></div>
            {editingEntry===key&&<>
              <Editor title="Update itinerary entry" fields={[{name:"day",label:"Date",type:"date",value:String(entry.day)},
                {name:"title",label:"Activity",value:String(entry.title)}]} onSubmit={value=>save("/itinerary/"+key,value,"PATCH")}/>
              {itineraryError&&<p role="alert" className="alert">{itineraryError}</p>}
              <button className="button outline" onClick={async ()=>{
                if(!removingEntry){setRemovingEntry(true);return;}
                try{await api("/itinerary/"+key,{method:"DELETE"},token);setEditingEntry("");setRemovingEntry(false);
                  await client.invalidateQueries({queryKey:["dashboard"]});}
                catch(err){setItineraryError((err as Error).message);}
              }}>{removingEntry?"Confirm removal":"Remove entry"}</button>
            </>}
          </article>;
        })}
        <Editor title="Add itinerary entry" fields={[{name:"day",label:"Date",type:"date"},{name:"title",label:"Activity"}]} onSubmit={value=>save("/itinerary",value)}/>
      </>}
      {tab==="Notifications"&&data.data&&<DataTable rows={rows} columns={["message","created_at"]}/>}
      {tab==="Profile"&&<><p>{user.email}</p><Editor title="Update display name" fields={[{name:"name",label:"Name",value:user.name}]}
        onSubmit={async value=>{const updated=await api<typeof user>("/profile",{...post(value),method:"PATCH"},token);setSession({...session,user:updated});}}/></>}
      {tab==="Properties"&&<>
        <DataTable rows={rows} columns={["id","name","destination","destination_id"]}/>
        {destinations.data&&<details className="panel"><summary>Destination directory</summary><DataTable rows={destinations.data} columns={["id","name","country"]}/></details>}
        <Editor title="Create property" fields={propertyFields} onSubmit={value=>save("/manage/properties",value)}/>
        <label className="field">Select property<select value={propertyId} onChange={e=>setPropertyId(e.target.value)}>
          <option value="">Choose a property</option>{rows.map(p=><option key={String(p.id)} value={String(p.id)}>{String(p.name)}</option>)}</select></label>
        {selected&&<Editor key={propertyId} title="Edit property" fields={propertyFields.map(f=>({...f,value:String(selected[f.name==="destinationId"?"destination_id":f.name])}))}
          onSubmit={value=>save("/manage/properties/"+propertyId,value,"PATCH")}/>}
        {selectedProperty.data&&<DataTable rows={selectedProperty.data.rooms} columns={["id","name","capacity","base_cents"]}/>}
        {selected&&<Editor title="Create room type" fields={[{name:"name",label:"Room type name"},{name:"capacity",label:"Guest capacity",numeric:true},
          {name:"baseCents",label:"Nightly price in cents",numeric:true},{name:"inventory",label:"Number of physical rooms",numeric:true}]}
          onSubmit={value=>save(`/manage/properties/${propertyId}/rooms`,value)}/>}</>}
      {tab==="Inventory"&&<>
        <form className="panel actions" onSubmit={e=>{e.preventDefault();setRoomType(String(new FormData(e.currentTarget).get("roomType")));}}>
          <label className="field">Room type ID<input name="roomType" type="number" min="1" required/></label><button className="button">Load inventory</button>
        </form>{inventory.isError&&<p className="alert" role="alert">{inventory.error.message}</p>}
        {inventory.data&&<DataTable rows={inventory.data} columns={["id","label","active","stays"]}/>}
        <Editor title="Update physical room availability" fields={[{name:"id",label:"Physical room ID",numeric:true},{name:"active",label:"Availability",options:["active","inactive"]}]}
          onSubmit={value=>save("/manage/inventory/"+value.id,{active:value.active==="active"},"PATCH")}/></>}
      {tab==="Rate plans"&&<Editor title="Create rate plan" fields={[typeField,{name:"name",label:"Name"},{name:"discount",label:"Discount (%)",numeric:true},{name:"fee",label:"Cancellation fee (%)",numeric:true}]}
        onSubmit={({roomType,...value})=>save(`/manage/room-types/${roomType}/rates`,value)}/>}
      {tab==="Seasonal pricing"&&<Editor title="Create seasonal rate" fields={[typeField,{name:"start",label:"From",type:"date"},{name:"end",label:"Until",type:"date"},{name:"nightlyCents",label:"Nightly rate in cents",numeric:true}]}
        onSubmit={({roomType,...value})=>save(`/manage/room-types/${roomType}/seasonal`,value)}/>}
      {tab==="Reconciliation"&&<>
        <Editor title="Compare supplier inventory" fields={[typeField,{name:"mode",label:"Mock supplier response",options:["normal","stale","timeout","outage"]}]}
          onSubmit={async value=>{setReconciliation(null);setReconciliation(await api<RecordRow>("/manage/reconciliation",post(value),token));}}/>
        {reconciliation&&<DataTable rows={[reconciliation]} columns={["state","attempt","authoritative","provider"]}/>}</>}
      {tab==="Analytics"&&data.data&&<><div className="panel"><h3>Confirmed reservations by property</h3>
        <div style={{height:250}}><ResponsiveContainer width="100%" height="100%"><BarChart data={rows.slice(0,8)}>
          <CartesianGrid strokeDasharray="3 3"/><XAxis dataKey="name" hide/><YAxis allowDecimals={false}/><Tooltip/><Bar dataKey="confirmed" fill="#397554"/></BarChart></ResponsiveContainer></div>
        <DataTable rows={rows} columns={["name","confirmed","revenue_cents"]}/></div>
        {destinationAnalytics.data&&<div className="panel"><h3>Destination analytics</h3><DataTable rows={destinationAnalytics.data} columns={["name","properties","confirmed","revenue_cents"]}/></div>}</>}
      {tab==="Users"&&data.data&&<><DataTable rows={rows} columns={["id","name","email","role"]}/>
        <Editor title="Change role" fields={[{name:"id",label:"User ID"},{name:"role",label:"Role",options:["traveler","manager","support","admin"]}]}
          onSubmit={value=>save("/admin/users/"+String(value.id),{role:value.role},"PATCH")}/></>}
      {tab==="Jobs"&&data.data&&<DataTable rows={rows} columns={["id","name","changed","finished_at"]}/>}
      {tab==="Audit history"&&data.data&&<DataTable rows={rows} columns={["id","reservation_id","actor_id","action","created_at"]}/>}
      {tab==="Incidents"&&data.data&&<><DataTable rows={rows} columns={["id","kind","severity","state","description","detected_at","root_cause","resolution","verification"]}/>
        <Editor title="Record incident" fields={[{name:"kind",label:"Incident type",options:kind},{name:"severity",label:"Severity",options:["low","medium","high"]},
          {name:"description",label:"Description",type:"textarea"}]} onSubmit={value=>save("/admin/incidents",value)}/>
        <Editor title="Verify recovery" fields={[{name:"id",label:"Incident ID"},{name:"rootCause",label:"Root cause",type:"textarea"},
          {name:"resolution",label:"Resolution",type:"textarea"},{name:"verification",label:"Recovery evidence",type:"textarea"}]}
          onSubmit={({id,...value})=>save("/admin/incidents/"+id,value,"PATCH")}/></>}
    </section></div>
  </div>;
}
