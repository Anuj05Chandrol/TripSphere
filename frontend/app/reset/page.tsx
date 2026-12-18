"use client";
import Link from "next/link";
import { useState } from "react";
import { api,post } from "../providers";
export default function Reset(){
  const [done,setDone]=useState(false);
  const [error,setError]=useState("");
  return <section className="auth inner"><h1>Set a new password</h1>{done?<p className="success">Password updated. <Link href="/login">Sign in</Link></p>:
    <form className="panel" onSubmit={async event=>{
      event.preventDefault();setError("");
      try{await api("/auth/reset",post({token:location.hash.slice(1),password:new FormData(event.currentTarget).get("password")}));setDone(true);}
      catch(err){setError((err as Error).message);}
    }}><label className="field">New password<input name="password" type="password" autoComplete="new-password" minLength={10} required/></label>
      {error&&<p className="alert" role="alert">{error}</p>}<button className="button">Update password</button></form>}</section>;
}
