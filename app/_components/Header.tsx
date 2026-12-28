import Image from "next/image";
import Link from "next/link";
import HeaderAuthControls from "@/app/_components/HeaderAuthControls";

const navLinks = [
  { label: "courses", href: "/courses" },
  { label: "interview", href: "/interview" },
  { label: "problems", href: "/problems" },
  { label: "blog", href: "/blog" },
];

function Header({
  redirectIfSignedIn = false,
}: {
  redirectIfSignedIn?: boolean;
}) {
  return (
    <header
      data-site-header
      className="sticky top-0 z-50 border-b border-white/5 bg-[#05060a]/80 backdrop-blur-xl supports-[backdrop-filter]:bg-[#05060a]/60"
    >
      <div className="pointer-events-none absolute inset-x-0 -bottom-px h-px bg-gradient-to-r from-transparent via-cyan-400/50 to-fuchsia-400/50" />
      <div className="max-w-7xl mx-auto flex h-16 items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link href="/" className="flex items-center gap-2.5 group">
          <Image
            src="/logo.png"
            alt="LynxDEV"
            width={36}
            height={36}
            className="transition-transform duration-300 group-hover:scale-105"
          />
          <span className="text-xl font-bold font-display tracking-tight">
            <span className="neon-text-gradient">LynxDEV</span>
          </span>
        </Link>

        <nav className="hidden md:flex items-center gap-7">
          {navLinks.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="group relative font-mono text-sm text-slate-400 hover:text-white transition-colors"
            >
              <span className="text-cyan-400/60 group-hover:text-cyan-300 transition-colors">
                ~/
              </span>
              {link.label}
              <span className="absolute -bottom-1 left-0 h-px w-full origin-left scale-x-0 bg-gradient-to-r from-cyan-400 to-fuchsia-400 shadow-[0_0_8px_rgba(34,211,238,0.6)] transition-transform duration-300 group-hover:scale-x-100" />
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-3">
          <div className="hidden lg:flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.03] px-3.5 py-1.5">
            <span className="neon-pulse w-1.5 h-1.5 rounded-full bg-lime-400" />
            <span className="font-mono text-[11px] text-slate-400">
              system: online
            </span>
          </div>
          <HeaderAuthControls redirectIfSignedIn={redirectIfSignedIn} />
        </div>
      </div>
    </header>
  );
}

export default Header;
