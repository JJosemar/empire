import { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Search } from "lucide-react";
import { cn } from "@/lib/utils";
import { COUNTRIES, Country, findCountryByCode } from "@/lib/countries";

interface PhoneInputProps {
  value: string;                        // local national number (digits only)
  onChange: (value: string) => void;
  countryCode: string;                  // ISO alpha-2
  onCountryChange: (code: string) => void;
  placeholder?: string;
  className?: string;
  searchPlaceholder?: string;
  autoComplete?: string;
  id?: string;
  name?: string;
}

export function PhoneInput({
  value,
  onChange,
  countryCode,
  onCountryChange,
  placeholder,
  className,
  searchPlaceholder = "Search country…",
  autoComplete = "tel-national",
  id,
  name,
}: PhoneInputProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const wrapRef = useRef<HTMLDivElement>(null);
  const country: Country = findCountryByCode(countryCode) || COUNTRIES.find(c => c.code === "US")!;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return COUNTRIES;
    return COUNTRIES.filter(c =>
      c.name.toLowerCase().includes(q) ||
      c.namePt.toLowerCase().includes(q) ||
      c.dialCode.includes(q) ||
      c.code.toLowerCase().includes(q)
    );
  }, [search]);

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  return (
    <div ref={wrapRef} className={cn("relative", className)}>
      <div className="flex h-10 w-full rounded-md border border-input bg-background ring-offset-background focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2 overflow-hidden">
        <button
          type="button"
          onClick={() => setOpen(o => !o)}
          className="flex items-center gap-1 px-2.5 border-r border-input bg-muted/40 hover:bg-muted transition text-sm shrink-0"
          aria-label="Select country"
        >
          <span className="text-base leading-none">{country.flag}</span>
          <span className="font-medium text-foreground/80">{country.dialCode}</span>
          <ChevronDown className="w-3.5 h-3.5 text-muted-foreground" />
        </button>
        <input
          id={id}
          name={name}
          type="tel"
          inputMode="numeric"
          autoComplete={autoComplete}
          placeholder={placeholder}
          value={value}
          onChange={(e) => onChange(e.target.value.replace(/[^\d\s-]/g, ""))}
          className="flex-1 min-w-0 bg-transparent px-3 py-2 text-base md:text-sm placeholder:text-muted-foreground focus:outline-none"
        />
      </div>

      {open && (
        <div className="absolute z-50 mt-1 w-[min(360px,90vw)] rounded-md border border-border bg-popover text-popover-foreground shadow-lg">
          <div className="p-2 border-b border-border">
            <div className="flex items-center gap-2 px-2 py-1.5 rounded bg-muted/50">
              <Search className="w-3.5 h-3.5 text-muted-foreground" />
              <input
                autoFocus
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={searchPlaceholder}
                className="flex-1 bg-transparent text-sm focus:outline-none"
              />
            </div>
          </div>
          <ul className="max-h-64 overflow-y-auto py-1">
            {filtered.map(c => (
              <li key={c.code}>
                <button
                  type="button"
                  onClick={() => { onCountryChange(c.code); setOpen(false); setSearch(""); }}
                  className={cn(
                    "w-full flex items-center gap-2 px-3 py-2 text-sm text-left hover:bg-muted transition",
                    c.code === country.code && "bg-muted/60"
                  )}
                >
                  <span className="text-base">{c.flag}</span>
                  <span className="flex-1 truncate">{c.name}</span>
                  <span className="text-muted-foreground text-xs">{c.dialCode}</span>
                  {c.code === country.code && <Check className="w-3.5 h-3.5 text-primary" />}
                </button>
              </li>
            ))}
            {filtered.length === 0 && (
              <li className="px-3 py-6 text-center text-sm text-muted-foreground">No results</li>
            )}
          </ul>
        </div>
      )}
    </div>
  );
}
