import { MeanReversionDashboard } from "@/components/MeanReversionDashboard";

export default function Home() {
  return (
    <div className="min-h-screen bg-gradient-to-br from-zinc-100 via-white to-emerald-50 py-16 text-zinc-900">
      <div className="mx-auto w-full max-w-6xl px-6">
        <MeanReversionDashboard />
      </div>
    </div>
  );
}
