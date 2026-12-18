import type { Metadata } from "next";
import { Providers } from "./providers";
import "./styles.css";
export const metadata: Metadata = {
  title: "TripSphere | Find your next stay",
  description: "Explore destinations and book boutique stays in the TripSphere travel sandbox.",
};
export default function Layout({children}:{children:React.ReactNode}) {
  return <html lang="en"><body><Providers>{children}</Providers></body></html>;
}
