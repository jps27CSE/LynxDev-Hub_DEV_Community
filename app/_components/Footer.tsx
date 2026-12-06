import Link from "next/link";
import { VersionBadge } from "@/components/VersionBadge";

const footerLinks = [
  { label: "Courses", href: "/courses" },
  { label: "Roadmaps", href: "/roadmaps" },
  { label: "DSA", href: "/dsa" },
  { label: "Blog", href: "/blog" },
  { label: "What's New", href: "/whats-new" },
];

const socialLinks = [
  {
    label: "YouTube",
    href: "https://www.youtube.com/playlist?list=PLiGGopVZ-5D3M-sZgSgpAmaJdNKctKnlt",
  },
  { label: "GitHub", href: "https://github.com/jps27cse" },
  { label: "LinkedIn", href: "https://www.linkedin.com/in/jps27cse" },
];

function Footer() {
  return (
    <footer className="border-t border-white/10 bg-[#05060a] py-12">
      <div className="h-px w-full bg-gradient-to-r from-transparent via-cyan-400/40 to-transparent -mt-12 mb-12" />
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col md:flex-row items-center justify-between gap-8">
          <div className="text-center md:text-left">
            <h3 className="text-lg font-bold font-display">
              <span className="neon-text-gradient">LynxDEV</span>
            </h3>
            <p className="text-sm text-muted-foreground mt-1">
              Learn. Build. Grow. For Free.
            </p>
          </div>
          <div className="flex gap-8">
            <div>
              <h4 className="text-sm font-medium mb-3">Platform</h4>
              <ul className="space-y-2">
                {footerLinks.map((link) => (
                  <li key={link.label}>
                    <Link
                      href={link.href}
                      className="text-sm text-muted-foreground hover:text-cyan-200 transition-colors"
                    >
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h4 className="text-sm font-medium mb-3">Connect</h4>
              <ul className="space-y-2">
                {socialLinks.map((link) => (
                  <li key={link.label}>
                    <a
                      href={link.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-sm text-muted-foreground hover:text-fuchsia-200 transition-colors"
                    >
                      {link.label}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
        <div className="mt-10 pt-6 border-t border-border/40 text-center">
          <p className="text-xs text-muted-foreground">
            &copy; {new Date().getFullYear()} LynxDEV. All rights reserved.
          </p>
          <p className="text-[11px] text-muted-foreground/60 mt-2">
            <VersionBadge />
          </p>
        </div>
      </div>
    </footer>
  );
}

export default Footer;
