import Link from 'next/link';

export default function NoAccess() {
  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <div className="card max-w-md text-center">
        <h1 className="font-display text-xl font-semibold">Tiada akses</h1>
        <p className="mt-2 text-sm text-quiet">Akaun anda tiada kebenaran untuk halaman ini, atau belum diberi peranan. Hubungi pentadbir sistem.</p>
        <Link href="/" className="btn mt-4">Kembali</Link>
      </div>
    </main>
  );
}
