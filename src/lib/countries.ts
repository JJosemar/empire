export interface Country {
  code: string;          // ISO 3166-1 alpha-2
  name: string;          // English name
  namePt: string;        // Portuguese name
  dialCode: string;      // e.g. "+27"
  flag: string;          // emoji
}

// Curated, popular for international checkout. Sorted by name.
export const COUNTRIES: Country[] = [
  { code: "AO", name: "Angola", namePt: "Angola", dialCode: "+244", flag: "🇦🇴" },
  { code: "AR", name: "Argentina", namePt: "Argentina", dialCode: "+54", flag: "🇦🇷" },
  { code: "AU", name: "Australia", namePt: "Austrália", dialCode: "+61", flag: "🇦🇺" },
  { code: "AT", name: "Austria", namePt: "Áustria", dialCode: "+43", flag: "🇦🇹" },
  { code: "BE", name: "Belgium", namePt: "Bélgica", dialCode: "+32", flag: "🇧🇪" },
  { code: "BR", name: "Brazil", namePt: "Brasil", dialCode: "+55", flag: "🇧🇷" },
  { code: "CA", name: "Canada", namePt: "Canadá", dialCode: "+1", flag: "🇨🇦" },
  { code: "CV", name: "Cape Verde", namePt: "Cabo Verde", dialCode: "+238", flag: "🇨🇻" },
  { code: "CL", name: "Chile", namePt: "Chile", dialCode: "+56", flag: "🇨🇱" },
  { code: "CN", name: "China", namePt: "China", dialCode: "+86", flag: "🇨🇳" },
  { code: "CO", name: "Colombia", namePt: "Colômbia", dialCode: "+57", flag: "🇨🇴" },
  { code: "CD", name: "DR Congo", namePt: "RD Congo", dialCode: "+243", flag: "🇨🇩" },
  { code: "DK", name: "Denmark", namePt: "Dinamarca", dialCode: "+45", flag: "🇩🇰" },
  { code: "EG", name: "Egypt", namePt: "Egito", dialCode: "+20", flag: "🇪🇬" },
  { code: "FI", name: "Finland", namePt: "Finlândia", dialCode: "+358", flag: "🇫🇮" },
  { code: "FR", name: "France", namePt: "França", dialCode: "+33", flag: "🇫🇷" },
  { code: "DE", name: "Germany", namePt: "Alemanha", dialCode: "+49", flag: "🇩🇪" },
  { code: "GH", name: "Ghana", namePt: "Gana", dialCode: "+233", flag: "🇬🇭" },
  { code: "GR", name: "Greece", namePt: "Grécia", dialCode: "+30", flag: "🇬🇷" },
  { code: "GW", name: "Guinea-Bissau", namePt: "Guiné-Bissau", dialCode: "+245", flag: "🇬🇼" },
  { code: "HK", name: "Hong Kong", namePt: "Hong Kong", dialCode: "+852", flag: "🇭🇰" },
  { code: "IN", name: "India", namePt: "Índia", dialCode: "+91", flag: "🇮🇳" },
  { code: "ID", name: "Indonesia", namePt: "Indonésia", dialCode: "+62", flag: "🇮🇩" },
  { code: "IE", name: "Ireland", namePt: "Irlanda", dialCode: "+353", flag: "🇮🇪" },
  { code: "IL", name: "Israel", namePt: "Israel", dialCode: "+972", flag: "🇮🇱" },
  { code: "IT", name: "Italy", namePt: "Itália", dialCode: "+39", flag: "🇮🇹" },
  { code: "JP", name: "Japan", namePt: "Japão", dialCode: "+81", flag: "🇯🇵" },
  { code: "KE", name: "Kenya", namePt: "Quénia", dialCode: "+254", flag: "🇰🇪" },
  { code: "MO", name: "Macau", namePt: "Macau", dialCode: "+853", flag: "🇲🇴" },
  { code: "MY", name: "Malaysia", namePt: "Malásia", dialCode: "+60", flag: "🇲🇾" },
  { code: "MX", name: "Mexico", namePt: "México", dialCode: "+52", flag: "🇲🇽" },
  { code: "MA", name: "Morocco", namePt: "Marrocos", dialCode: "+212", flag: "🇲🇦" },
  { code: "MZ", name: "Mozambique", namePt: "Moçambique", dialCode: "+258", flag: "🇲🇿" },
  { code: "NL", name: "Netherlands", namePt: "Países Baixos", dialCode: "+31", flag: "🇳🇱" },
  { code: "NZ", name: "New Zealand", namePt: "Nova Zelândia", dialCode: "+64", flag: "🇳🇿" },
  { code: "NG", name: "Nigeria", namePt: "Nigéria", dialCode: "+234", flag: "🇳🇬" },
  { code: "NO", name: "Norway", namePt: "Noruega", dialCode: "+47", flag: "🇳🇴" },
  { code: "PE", name: "Peru", namePt: "Peru", dialCode: "+51", flag: "🇵🇪" },
  { code: "PH", name: "Philippines", namePt: "Filipinas", dialCode: "+63", flag: "🇵🇭" },
  { code: "PL", name: "Poland", namePt: "Polónia", dialCode: "+48", flag: "🇵🇱" },
  { code: "PT", name: "Portugal", namePt: "Portugal", dialCode: "+351", flag: "🇵🇹" },
  { code: "QA", name: "Qatar", namePt: "Catar", dialCode: "+974", flag: "🇶🇦" },
  { code: "RO", name: "Romania", namePt: "Roménia", dialCode: "+40", flag: "🇷🇴" },
  { code: "RU", name: "Russia", namePt: "Rússia", dialCode: "+7", flag: "🇷🇺" },
  { code: "SA", name: "Saudi Arabia", namePt: "Arábia Saudita", dialCode: "+966", flag: "🇸🇦" },
  { code: "SN", name: "Senegal", namePt: "Senegal", dialCode: "+221", flag: "🇸🇳" },
  { code: "SG", name: "Singapore", namePt: "Singapura", dialCode: "+65", flag: "🇸🇬" },
  { code: "ST", name: "São Tomé & Príncipe", namePt: "São Tomé e Príncipe", dialCode: "+239", flag: "🇸🇹" },
  { code: "ZA", name: "South Africa", namePt: "África do Sul", dialCode: "+27", flag: "🇿🇦" },
  { code: "KR", name: "South Korea", namePt: "Coreia do Sul", dialCode: "+82", flag: "🇰🇷" },
  { code: "ES", name: "Spain", namePt: "Espanha", dialCode: "+34", flag: "🇪🇸" },
  { code: "SE", name: "Sweden", namePt: "Suécia", dialCode: "+46", flag: "🇸🇪" },
  { code: "CH", name: "Switzerland", namePt: "Suíça", dialCode: "+41", flag: "🇨🇭" },
  { code: "TW", name: "Taiwan", namePt: "Taiwan", dialCode: "+886", flag: "🇹🇼" },
  { code: "TH", name: "Thailand", namePt: "Tailândia", dialCode: "+66", flag: "🇹🇭" },
  { code: "TR", name: "Turkey", namePt: "Turquia", dialCode: "+90", flag: "🇹🇷" },
  { code: "UA", name: "Ukraine", namePt: "Ucrânia", dialCode: "+380", flag: "🇺🇦" },
  { code: "AE", name: "United Arab Emirates", namePt: "Emirados Árabes Unidos", dialCode: "+971", flag: "🇦🇪" },
  { code: "GB", name: "United Kingdom", namePt: "Reino Unido", dialCode: "+44", flag: "🇬🇧" },
  { code: "US", name: "United States", namePt: "Estados Unidos", dialCode: "+1", flag: "🇺🇸" },
  { code: "UY", name: "Uruguay", namePt: "Uruguai", dialCode: "+598", flag: "🇺🇾" },
  { code: "VE", name: "Venezuela", namePt: "Venezuela", dialCode: "+58", flag: "🇻🇪" },
  { code: "VN", name: "Vietnam", namePt: "Vietname", dialCode: "+84", flag: "🇻🇳" },
  { code: "ZM", name: "Zambia", namePt: "Zâmbia", dialCode: "+260", flag: "🇿🇲" },
  { code: "ZW", name: "Zimbabwe", namePt: "Zimbabué", dialCode: "+263", flag: "🇿🇼" },
];

export const findCountryByCode = (code: string) =>
  COUNTRIES.find((c) => c.code === code.toUpperCase());

export const findCountryByDial = (dial: string) =>
  COUNTRIES.find((c) => c.dialCode === dial);
