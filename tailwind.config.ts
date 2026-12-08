import type { Config } from "tailwindcss";

export default {
  darkMode: ["class"],
  future: { hoverOnlyWhenSupported: true },
  content: ["./pages/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./app/**/*.{ts,tsx}", "./src/**/*.{ts,tsx}"],
  prefix: "",
  theme: {
    container: {
      center: true,
      padding: "2rem",
      screens: {
        "2xl": "1240px",
      },
    },
    extend: {
      fontFamily: {
        heading: ['Montserrat', 'sans-serif'],
        hero: ['Oswald', 'sans-serif'],
        body: ['Inter', 'sans-serif'],
        sans: ['Inter', 'sans-serif'],
      },
      colors: {
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        primary: {
          DEFAULT: "hsl(var(--primary))",
          foreground: "hsl(var(--primary-foreground))",
        },
        secondary: {
          DEFAULT: "hsl(var(--secondary))",
          foreground: "hsl(var(--secondary-foreground))",
        },
        destructive: {
          DEFAULT: "hsl(var(--destructive))",
          foreground: "hsl(var(--destructive-foreground))",
        },
        success: {
          DEFAULT: "hsl(var(--success))",
          foreground: "hsl(var(--success-foreground))",
        },
        warning: {
          DEFAULT: "hsl(var(--warning))",
          foreground: "hsl(var(--warning-foreground))",
        },
        danger: {
          DEFAULT: "hsl(var(--danger))",
          foreground: "hsl(var(--danger-foreground))",
        },
        info: {
          DEFAULT: "hsl(var(--info))",
          foreground: "hsl(var(--info-foreground))",
        },
        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))",
        },
        accent: {
          DEFAULT: "hsl(var(--accent))",
          foreground: "hsl(var(--accent-foreground))",
        },
        popover: {
          DEFAULT: "hsl(var(--popover))",
          foreground: "hsl(var(--popover-foreground))",
        },
        card: {
          DEFAULT: "hsl(var(--card))",
          foreground: "hsl(var(--card-foreground))",
        },
        "surface-1": "hsl(var(--surface-1))",
        "surface-2": "hsl(var(--surface-2))",
        overlay: "hsl(var(--overlay))",
        link: "hsl(var(--link))",
        tide: "hsl(var(--tide))",
        placeholder: "hsl(var(--placeholder))",
        highlight: {
          DEFAULT: "hsl(var(--highlight))",
          foreground: "hsl(var(--highlight-foreground))",
        },
        focal: {
          DEFAULT: "hsl(var(--focal))",
          foreground: "hsl(var(--focal-foreground))",
          strong: "hsl(var(--focal-strong))",
        },
        urgency: {
          DEFAULT: "hsl(var(--urgency))",
          foreground: "hsl(var(--urgency-foreground))",
        },
        support: {
          sage: "hsl(var(--support-sage))",
          clay: "hsl(var(--support-clay))",
          tide: "hsl(var(--support-tide))",
        },
        drake: {
          teal: "hsl(var(--drake-teal))",
          "teal-light": "hsl(var(--drake-teal-light))",
          gold: "hsl(var(--drake-gold))",
          "gold-hover": "hsl(var(--drake-gold-hover))",
          dark: "hsl(var(--drake-dark))",
          light: "hsl(var(--drake-light))",
          "cool-gray": "hsl(var(--drake-cool-gray))",
          "slate-gray": "hsl(var(--drake-slate-gray))",
        },
      },
      boxShadow: {
        card: '0 4px 12px rgba(0, 0, 0, 0.08)',
        dock: 'var(--app-shadow-dock)',
      },
      borderRadius: {
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
      },
      keyframes: {
        "accordion-down": {
          from: {
            height: "0",
          },
          to: {
            height: "var(--radix-accordion-content-height)",
          },
        },
        "accordion-up": {
          from: {
            height: "var(--radix-accordion-content-height)",
          },
          to: {
            height: "0",
          },
        },
        marquee: {
          "0%": { transform: "translateX(0%)" },
          "100%": { transform: "translateX(-50%)" },
        },
        "fade-in-up": {
          "0%": {
            opacity: "0",
            transform: "translateY(30px)",
          },
          "100%": {
            opacity: "1",
            transform: "translateY(0)",
          },
        },
        "fade-in": {
          "0%": { opacity: "0" },
          "100%": { opacity: "1" },
        },
        "screen-in": {
          from: { opacity: "0.5" },
          to: { opacity: "1" },
        },
        "route-progress": {
          from: { transform: "translateX(-100%)" },
          to: { transform: "translateX(400%)" },
        },
        "scale-in": {
          "0%": {
            opacity: "0",
            transform: "scale(0.95)",
          },
          "100%": {
            opacity: "1",
            transform: "scale(1)",
          },
        },
        "ken-burns": {
          "0%": {
            transform: "scale(1) translateX(0) translateY(0)",
          },
          "50%": {
            transform: "scale(1.1) translateX(-2%) translateY(-2%)",
          },
          "100%": {
            transform: "scale(1) translateX(0) translateY(0)",
          },
        },
        "star-glow": {
          "0%, 100%": {
            filter: "drop-shadow(0 0 2px hsl(40 87% 61%))",
            opacity: "1",
          },
          "50%": {
            filter: "drop-shadow(0 0 8px hsl(40 87% 70%))",
            opacity: "0.85",
          },
        },
      },
      animation: {
        "accordion-down": "accordion-down 0.2s ease-out",
        "accordion-up": "accordion-up 0.2s ease-out",
        marquee: "marquee var(--duration, 40s) linear infinite",
        "fade-in-up": "fade-in-up 0.6s ease-out",
        "fade-in": "fade-in 0.6s ease-out",
        "screen-in": "screen-in 0.16s ease-out",
        "route-progress": "route-progress 1.1s ease-in-out infinite",
        "scale-in": "scale-in 0.4s ease-out",
        "ken-burns": "ken-burns 20s ease-in-out infinite",
        "star-glow": "star-glow 2s ease-in-out infinite",
      },
    },
  },
  plugins: [require("tailwindcss-animate"), require("@tailwindcss/typography")],
} satisfies Config;
