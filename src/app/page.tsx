import { Explorer } from "@/components/explorer";
import { Header } from "@/components/header";

export const dynamic = "force-dynamic";

export default function Home() {
  return (
    <>
      <Header email={process.env.CONTACT_EMAIL} />
      <Explorer />
    </>
  );
}
