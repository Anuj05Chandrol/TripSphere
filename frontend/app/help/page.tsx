import Link from "next/link";
export default function Help(){return <section className="frame inner"><h1>Help with your trip</h1>
  <article className="panel"><h2>Booking and availability</h2><p>Choose your dates and a rate plan to hold an available room for ten minutes. The checkout total includes the pricing rules and applicable sandbox tax.</p></article>
  <article className="panel"><h2>Cancellations and refunds</h2><p>Open the reservation from your workspace, review its rate plan terms, and confirm cancellation. Applicable refunds appear on the reservation.</p><Link className="button" href="/dashboard">Open workspace</Link></article>
  <article className="panel"><h2>Sandbox payments</h2><p>Choose a payment outcome on the reservation screen to simulate checkout. No card details are required.</p></article></section>;}
