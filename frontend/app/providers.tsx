"use client";
import { QueryClient,QueryClientProvider } from "@tanstack/react-query";
import { createContext,useContext,useEffect,useState } from "react";
import Link from "next/link";
import { Compass, ArrowUpRight } from "lucide-react";

export type User={id:string;name:string;email:string;role:"traveler"|"manager"|"support"|"admin"};
type Session={user:User;accessToken:string};
let pendingRefresh:Promise<Session>|undefined;
function restoreSession(){
  pendingRefresh??=api<Session>("/auth/refresh",{method:"POST"}).finally(()=>{pendingRefresh=undefined;});
  return pendingRefresh;
}
export async function api<T>(path:string,options:RequestInit={},token?:string):Promise<T>{
  const headers=new Headers(options.headers);
  if(options.body) headers.set("Content-Type","application/json");
  if(token) headers.set("Authorization","Bearer "+token);
  const response=await fetch("/api/v1"+path,{...options,headers});
  const body=await response.json();
  if(!response.ok) throw new Error(body.fields?.[0]?.message ?? body.error ?? body.detail ?? "The request could not be completed.");
  return body;
}
export const post=(body:unknown):RequestInit=>({method:"POST",body:JSON.stringify(body)});
export const money=(cents:number|string)=>new Intl.NumberFormat("en-US",{style:"currency",currency:"USD",
  minimumFractionDigits:Number(cents)%100===0?0:2,maximumFractionDigits:2}).format(Number(cents)/100);
const SessionContext=createContext<{session:Session|null;setSession:(v:Session|null)=>void;loading:boolean}>({
  session:null,setSession:()=>{},loading:true,
});
export const useSession=()=>useContext(SessionContext);

export function Providers({children}:{children:React.ReactNode}){
  const [client]=useState(()=>new QueryClient({defaultOptions:{queries:{retry:false,staleTime:10000}}}));
  const [session,setSession]=useState<Session|null>(null);
  const [loading,setLoading]=useState(true);
  const [notice,setNotice]=useState("");
  useEffect(()=>{
    let active=true;
    restoreSession()
      .then(value=>{if(active)setSession(value);}).catch(()=>{}).finally(()=>{if(active)setLoading(false);});
    return ()=>{active=false;};
  },[]);
  useEffect(()=>{
    if(!session)return;
    const timer=window.setTimeout(()=>{
      restoreSession().then(setSession).catch(()=>{});
    },14*60000);
    return ()=>window.clearTimeout(timer);
  },[session]);
  async function logout(){
    try{await api("/auth/logout",{method:"POST"});setSession(null);client.clear();setNotice("");}
    catch(error){setNotice((error as Error).message);}
  }
  return <QueryClientProvider client={client}><SessionContext.Provider value={{session,setSession,loading}}>
    <a className="skip" href="#main">Skip to content</a>
    <header className="site-header"><div className="frame nav">
      <Link className="brand" href="/"><span className="brand-mark"><Compass size={20}/></span>TripSphere<span>.</span></Link>
      <nav aria-label="Main navigation"><Link href="/#destinations">Destinations</Link><Link href="/#stays">Discover stays</Link><Link href="/help">Help</Link></nav>
      <div className="nav-actions">{session?<><Link href="/dashboard" className="button small">{session.user.role==="traveler"?"My trips":"Workspace"}</Link>
        <button className="text-button" onClick={logout}>Sign out</button></>:<Link href="/login" className="button small">Sign in <ArrowUpRight size={15}/></Link>}</div>
    </div></header>
    {notice&&<p role="alert" className="frame alert">{notice}</p>}
    <main id="main">{children}</main>
    <footer className="footer"><div className="frame"><Link href="/" className="brand"><Compass/>TripSphere<span>.</span></Link><p>Travel booking sandbox · Synthetic listings · USD</p><div><Link href="/about">About</Link><Link href="/help">Help</Link></div></div></footer>
  </SessionContext.Provider></QueryClientProvider>;
}
