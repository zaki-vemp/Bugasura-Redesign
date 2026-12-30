import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-[#F7F8F9] px-6 text-center">
      <p className="font-mono text-sm font-semibold text-[#0C66E4]">404</p>
      <h1 className="mt-2 text-2xl font-bold text-[#172B4D]">Page not found</h1>
      <p className="mt-2 max-w-sm text-sm text-[#626F86]">
        The page you requested does not exist in Bugasura Board.
      </p>
      <Link
        href="/"
        className="mt-6 rounded-md bg-[#0C66E4] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#0055CC]"
      >
        Back to board
      </Link>
    </main>
  );
}
