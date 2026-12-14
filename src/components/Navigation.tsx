import { Link, useLocation } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Menu, X, ArrowRight } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { BrandWordmark } from "@/components/BrandWordmark";
import { INTRO_URL, buildPunchPassUrl } from "@/data/pricing";
import { trackPunchPassClick } from "@/hooks/useMetaPixel";

interface NavigationProps {
  transparent?: boolean;
  isScrolled?: boolean;
}

const Navigation = ({ transparent = false, isScrolled = false }: NavigationProps) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const location = useLocation();
  const navLinks = [{
    name: "Home",
    path: "/"
  }, {
    name: "About",
    path: "/about"
  }, {
    name: "Schedule",
    path: "/schedule"
  }, {
    name: "Pricing",
    path: "/pricing"
  }, {
    name: "1:1 Coaching",
    path: "/coaching"
  }, {
    name: "Insights",
    path: "/insights"
  }, {
    name: "Contact",
    path: "/contact"
  }, {
    name: "Intake",
    path: "/intake"
  }];
  const isActive = (path: string) => location.pathname === path;
  
  // Conditional background: transparent over hero, solid with blur when scrolled
  const bgClass = transparent && !isScrolled 
    ? "bg-transparent" 
    : "bg-background/95 backdrop-blur-md border-b border-border/50";
    
  return <nav className={cn(bgClass, "transition-colors duration-300")}>
      <div className="container mx-auto px-4">
        <div className={cn("flex items-center justify-between transition-all duration-300", isScrolled ? "h-14" : "h-16")}>
          <Link to="/" className="flex-shrink-0">
            <BrandWordmark alt="Drake Fitness"  tone={transparent && !isScrolled ? "white" : "auto"} className="h-auto w-36 md:w-44"  />
          </Link>

          <div className="hidden lg:flex items-center space-x-1">
            {navLinks.map(link => <Link key={link.path} to={link.path} className={`px-4 py-2 rounded-md text-sm font-medium font-body transition-colors ${isActive(link.path) ? "text-primary" : "text-foreground hover:text-primary"}`}>
                {link.name}
              </Link>)}
            <Button asChild variant="gold" size="sm" className="ml-3">
              <a href={buildPunchPassUrl(INTRO_URL, 'nav-try-free')} target="_blank" rel="noopener noreferrer" onClick={() => trackPunchPassClick('nav-try-free')}>
                Try Free <ArrowRight className="ml-1 h-4 w-4" />
              </a>
            </Button>
          </div>

          <button onClick={() => setMobileMenuOpen(!mobileMenuOpen)} className="lg:hidden p-2" aria-label="Toggle menu">
            {mobileMenuOpen ? <X size={24} /> : <Menu size={24} />}
          </button>
        </div>
      </div>

      {mobileMenuOpen && <div className="lg:hidden border-t border-border bg-background">
          <div className="container mx-auto px-4 py-4 space-y-2">
            {navLinks.map(link => <Link key={link.path} to={link.path} onClick={() => setMobileMenuOpen(false)} className={`block px-4 py-3 rounded-md text-sm font-medium ${isActive(link.path) ? "bg-primary/10 text-primary" : "text-foreground hover:bg-muted"}`}>
                {link.name}
              </Link>)}
            <Button asChild variant="gold" className="w-full mt-2">
              <a href={buildPunchPassUrl(INTRO_URL, 'nav-mobile-try-free')} target="_blank" rel="noopener noreferrer" onClick={() => { trackPunchPassClick('nav-mobile-try-free'); setMobileMenuOpen(false); }}>
                Try 2 Classes Free <ArrowRight className="ml-2 h-4 w-4" />
              </a>
            </Button>
          </div>
        </div>}
    </nav>;
};
export default Navigation;