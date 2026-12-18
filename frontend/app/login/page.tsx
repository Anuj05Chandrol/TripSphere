"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { api,post,useSession,type User } from "../providers";
const schema=z.object({email:z.email(),password:z.string().min(10,"Enter at least 10 characters"),name:z.string()});
export default function Login(){
  const [registering,setRegistering]=useState(false);
  const [error,setError]=useState("");
  const [reset,setReset]=useState(false);
  const [message,setMessage]=useState("");
  const router=useRouter();
  const {setSession}=useSession();
  const {register,handleSubmit,formState:{errors,isSubmitting}}=useForm<z.infer<typeof schema>>({
    resolver:zodResolver(schema),defaultValues:{email:"",password:"",name:""},
  });
  return <section className="auth inner"><p className="eyebrow">TRAVELER AND STAFF ACCESS</p><h1>{reset?"Reset password":registering?"Create account":"Sign in"}</h1>
    <form className="panel" onSubmit={reset?async e=>{
      e.preventDefault();setError("");setMessage("");
      const data=new FormData(e.currentTarget);
      try{await api("/auth/forgot",post({email:data.get("email")}));setMessage("If this account exists, a reset link was added to the local mail capture.");}
      catch(err){setError((err as Error).message);}
    }:handleSubmit(async values=>{
      setError("");
      if(registering&&values.name.trim().length<2){setError("Enter your name.");return;}
      try{
        const session=await api<{user:User;accessToken:string}>("/auth/"+(registering?"register":"login"),post(registering?values:{email:values.email,password:values.password}));
        const next=new URLSearchParams(location.search).get("next");
        const destination=next&&/^\/properties\/\d+(\?|$)/.test(next)?next:"/";
        setSession(session);router.push(session.user.role==="traveler"?destination:"/dashboard");
      }catch(err){setError((err as Error).message);}
    })}>
      {registering&&!reset&&<label className="field">Name<input autoComplete="name" {...register("name")}/></label>}
      <label className="field">Email{reset?<input name="email" type="email" required/>:<input type="email" autoComplete="email" {...register("email")}/>}</label>
      {!reset&&<label className="field">Password<input type="password" autoComplete={registering?"new-password":"current-password"} {...register("password")}/></label>}
      {(error||!reset&&(errors.email||errors.password))&&<p role="alert" className="alert">{error||errors.email?.message||errors.password?.message}</p>}
      {message&&<p role="status" className="success">{message}</p>}
      <button className="button" disabled={isSubmitting}>{reset?"Send reset link":registering?"Create account":"Sign in"}</button>
    </form>
    <div className="actions"><button className="text-button" onClick={()=>{setReset(false);setRegistering(reset?false:!registering);setError("");setMessage("");}}>{registering||reset?"Back to sign in":"Create an account"}</button>
      {!reset&&!registering&&<button className="text-button" onClick={()=>{setReset(true);setError("");}}>Forgot password?</button>}</div>
  </section>;
}
