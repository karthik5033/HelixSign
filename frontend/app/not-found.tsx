import Link from "next/link";

export default function NotFound() {
 return (
 <div className="min-h-screen bg-[#fafafa] text-[#171717] flex flex-col items-center justify-center p-6 text-center">
 <h1 className="text-6xl font-bold text-[#f97316]">404</h1>
 <p className="mt-4 text-[#6b7280] text-lg">Page not found</p>
 <Link
 href="/"
 className="mt-6 px-4 py-2 bg-[#171717] hover:bg-[#262626] text-white font-semibold rounded-lg text-sm"
 >
 Return Home
 </Link>
 </div>
 );
}

