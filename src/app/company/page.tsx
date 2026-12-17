import { redirect } from "next/navigation";

// 原「妖股行情」页并入独立的股市交易台 /trade
export default function CompanyMarketRedirect() {
  redirect("/trade");
}
