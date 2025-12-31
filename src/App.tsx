import { useState, useMemo, useEffect } from 'react';
import type { ChangeEvent, FormEvent, FC } from 'react';
import {
  Building2, Users, Briefcase, Plane, FlaskConical,
  AlertTriangle, CheckCircle2, Euro, TrendingUp, Download,
  ShieldCheck, Loader2, Send, RefreshCcw, ArrowLeft
} from 'lucide-react';

// Firebase Imports
import { initializeApp, getApps } from 'firebase/app';
import { getAuth, signInAnonymously, onAuthStateChanged } from 'firebase/auth';
import { getFirestore, collection, addDoc, onSnapshot, query, serverTimestamp } from 'firebase/firestore';
import type { FirebaseApp } from 'firebase/app';
import type { User as FirebaseUser, Auth } from 'firebase/auth';
import type { Firestore, DocumentData } from 'firebase/firestore';

// --- TYPES & INTERFACES ---

interface Expenses {
  personnelResearch: number;
  personnelAdmin: number;
  externalPartners: number;
  depreciation: number;
  travel: number;
  consumables: number;
  innovation: number;
}

interface LeadInfo {
  fullName: string;
  company: string;
  email: string;
  phone: string;
  kad: string;
  gemi: string;
}

interface CalculationResults {
  base: number;
  extra: number;
  total: number;
  taxSaving: number;
  finalMultiplier: number;
  adminViolation: boolean;
  requiresAuditor: boolean;
}

// --- FIREBASE INITIALIZATION ---
// Αντικαταστήστε με τα δικά σας κλειδιά από το Firebase Console
const firebaseConfig = {
  apiKey: "", 
  authDomain: "",
  projectId: "ek-investments-rd",
  storageBucket: "",
  messagingSenderId: "",
  appId: ""
};

const isFirebaseEnabled = firebaseConfig.apiKey !== "";
const app: FirebaseApp | null = isFirebaseEnabled ? (getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig)) : null;
const auth: Auth | null = app ? getAuth(app) : null;
const db: Firestore | null = app ? getFirestore(app) : null;
const appId = 'ek-investments-app';

// --- UI COMPONENTS ---

const EKLogo = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 280 80" className={className} fill="none" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="owlGrad" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#1e293b" />
        <stop offset="100%" stopColor="#0f172a" />
      </linearGradient>
    </defs>
    <g transform="translate(10, 10)">
      <path d="M24 2C16 2 10 8 10 16V44C10 50 16 56 24 56C32 56 38 50 38 44V16C38 8 32 2 24 2Z" fill="url(#owlGrad)" />
      <path d="M14 6L8 0M34 6L40 0" stroke="#1e293b" strokeWidth="2.5" strokeLinecap="round" />
      <circle cx="18" cy="18" r="3" fill="#fbbf24" />
      <circle cx="30" cy="18" r="3" fill="#fbbf24" />
      <path d="M24 22L21 26H27L24 22Z" fill="#fbbf24" />
      <path d="M16 40C16 40 20 44 24 44C28 44 32 40 32 40" stroke="white" strokeWidth="1.5" strokeLinecap="round" opacity="0.3" />
    </g>
    <text x="65" y="35" className="font-bold" style={{ fontSize: '28px', fontWeight: '900', fill: '#0f172a', fontFamily: 'Inter, sans-serif' }}>EK</text>
    <text x="65" y="55" className="tracking-[0.3em]" style={{ fontSize: '14px', fontWeight: '600', fill: '#64748b', fontFamily: 'Inter, sans-serif' }}>INVESTMENTS</text>
  </svg>
);

const App: FC = () => {
  const [user, setUser] = useState<FirebaseUser | null>(null);
  const [view, setView] = useState<'calculator' | 'admin'>('calculator'); 
  const [leads, setLeads] = useState<Array<DocumentData & { id: string }>>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [submitted, setSubmitted] = useState<boolean>(false);
  const [firebaseError, setFirebaseError] = useState<boolean>(!isFirebaseEnabled);
  
  const [expenses, setExpenses] = useState<Expenses>({
    personnelResearch: 0,
    personnelAdmin: 0,
    externalPartners: 0,
    depreciation: 0,
    travel: 0,
    consumables: 0,
    innovation: 0
  });

  const [profile, setProfile] = useState<string>('standard'); 
  const [isSME, setIsSME] = useState<boolean>(false);
  const [isHighIntensity, setIsHighIntensity] = useState<boolean>(false);
  const [isIncreasing, setIsIncreasing] = useState<boolean>(false);
  const [showLeadForm, setShowLeadForm] = useState<boolean>(false);
  const [leadInfo, setLeadInfo] = useState<LeadInfo>({ fullName: '', company: '', email: '', phone: '', kad: '', gemi: '' });

  const format = (v: number) => new Intl.NumberFormat('el-GR', { style: 'currency', currency: 'EUR' }).format(v);

  // --- AUTH ---
  useEffect(() => {
    if (!auth) return;
    signInAnonymously(auth).catch(() => setFirebaseError(true));
    const unsubscribe = onAuthStateChanged(auth, setUser);
    return () => unsubscribe();
  }, []);

  // --- FETCH LEADS ---
  useEffect(() => {
    if (!user || view !== 'admin' || !db) return;
    const leadsRef = collection(db, 'artifacts', appId, 'public', 'data', 'leads');
    const q = query(leadsRef);
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const data: Array<DocumentData & { id: string }> = snapshot.docs.map((doc) => ({
        id: doc.id,
        ...(doc.data() as DocumentData),
      }));
      setLeads(data.sort((a, b) => (b.timestamp?.seconds || 0) - (a.timestamp?.seconds || 0)));
    }, () => setFirebaseError(true));
    return () => unsubscribe();
  }, [user, view]);

  // --- CALCULATION LOGIC (Article 22A / FEK 198/2024) ---
  const results = useMemo<CalculationResults>(() => {
    const pR = Number(expenses.personnelResearch) || 0;
    const pA = Number(expenses.personnelAdmin) || 0;
    
    // Όριο 20% για διοικητικό προσωπικό επί του ερευνητικού
    const maxAdmin = pR * 0.2;
    const eligibleAdmin = Math.min(pA, maxAdmin);
    
    const base = pR + eligibleAdmin + Number(expenses.externalPartners) + Number(expenses.depreciation) + 
                 Number(expenses.travel) + Number(expenses.consumables) + Number(expenses.innovation);
    
    // Ποσοστά Προσαύξησης
    let multiplier = 1.0; // Βασική: 100%
    if (profile === 'collaboration') multiplier = 1.5; // Συνεργασία: 150%
    if (isSME && isHighIntensity) multiplier = 2.0; // ΜΜΕ Υψηλής Έντασης: 200%
    
    // Bonus Έντασης +15%
    const finalMultiplier = isIncreasing ? multiplier + 0.15 : multiplier;
    
    const extra = base * finalMultiplier;
    const taxSaving = extra * 0.22;

    return { 
      base, extra, total: base + extra, taxSaving,
      finalMultiplier: finalMultiplier + 1,
      adminViolation: pA > maxAdmin,
      requiresAuditor: base > 60000
    };
  }, [expenses, profile, isSME, isHighIntensity, isIncreasing]);

  const fees = useMemo(() => ({
    setup: results.base <= 500000 ? 2500 : 3500,
    success: results.taxSaving * 0.05,
    preAssessment: 250
  }), [results]);

  // --- HANDLERS ---
  const handleInput = (e: ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setExpenses(prev => ({ ...prev, [name]: parseFloat(value) || 0 }));
  };

  const handleLeadInput = (e: ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setLeadInfo(prev => ({ ...prev, [name]: value }));
  };

  const handleSubmitLead = async (e: FormEvent) => {
    e.preventDefault();
    if (!db || !user) {
        setSubmitted(true);
        setTimeout(() => setShowLeadForm(false), 3000);
        return;
    }
    setLoading(true);
    try {
      const leadsRef = collection(db, 'artifacts', appId, 'public', 'data', 'leads');
      await addDoc(leadsRef, {
        ...leadInfo,
        taxSaving: results.taxSaving,
        baseExpenses: results.base,
        timestamp: serverTimestamp(),
      });
      setSubmitted(true);
      setTimeout(() => { setShowLeadForm(false); setSubmitted(false); }, 4000);
    } catch (err) { console.error(err); }
    setLoading(false);
  };

  const InputField = ({ label, name, value, onChange, icon: Icon, suffix = "€" }: any) => (
    <div className="flex flex-col gap-1.5">
      <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">{label}</label>
      <div className="relative group">
        <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-slate-400 group-focus-within:text-blue-600 transition-colors">
          <Icon size={18} />
        </div>
        <input
          type="number"
          name={name}
          value={value || ''}
          onChange={onChange}
          placeholder="0.00"
          className="block w-full pl-12 pr-12 py-3.5 bg-slate-50 border border-slate-200 rounded-2xl shadow-sm group-hover:border-slate-300 focus:ring-4 focus:ring-blue-500/10 focus:border-blue-600 outline-none text-sm font-semibold transition-all"
        />
        <div className="absolute inset-y-0 right-0 pr-4 flex items-center pointer-events-none text-slate-300 font-bold text-xs">{suffix}</div>
      </div>
    </div>
  );

  if (view === 'admin') return (
    <div className="min-h-screen bg-slate-50 p-6 font-sans">
      <div className="max-w-5xl mx-auto bg-white rounded-[2.5rem] shadow-2xl overflow-hidden border">
        <div className="bg-slate-900 p-8 text-white flex justify-between items-center">
          <div className="flex items-center gap-4">
            <div className="p-3 bg-blue-600 rounded-2xl shadow-lg"><Users size={24} /></div>
            <h2 className="text-xl font-black tracking-tight">Leads Dashboard</h2>
          </div>
          <button onClick={() => setView('calculator')} className="flex items-center gap-2 px-6 py-2.5 bg-white/10 hover:bg-white/20 rounded-xl text-sm font-bold transition-all"><ArrowLeft size={16} /> Πίσω</button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead className="bg-slate-50 border-b">
              <tr className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
                <th className="p-6">Πελάτης</th>
                <th className="p-6">Εταιρεία / ΚΑΔ</th>
                <th className="p-6">Όφελος</th>
                <th className="p-6">Ημ/νία</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {leads.length === 0 ? (
                <tr><td colSpan={4} className="p-20 text-center text-slate-400 italic font-medium">Αναμονή για καταχωρήσεις...</td></tr>
              ) : leads.map(l => (
                <tr key={l.id} className="hover:bg-slate-50 transition-colors">
                  <td className="p-6">
                    <p className="font-black">{l.fullName}</p>
                    <p className="text-xs text-slate-500">{l.email}</p>
                    <p className="text-xs text-slate-500">{l.phone}</p>
                  </td>
                  <td className="p-6">
                    <p className="font-bold">{l.company}</p>
                    <p className="text-[10px] text-slate-400">ΚΑΔ: {l.kad} | ΓΕΜΗ: {l.gemi}</p>
                  </td>
                  <td className="p-6"><span className="px-3 py-1 bg-green-100 text-green-700 rounded-full font-black text-xs">{format(l.taxSaving)}</span></td>
                  <td className="p-6 text-xs text-slate-400 italic">
                    {l.timestamp?.toDate() ? l.timestamp.toDate().toLocaleDateString('el-GR') : '-'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#f8fafc] p-4 md:p-12 font-sans text-slate-900 leading-tight">
      <div className="max-w-7xl mx-auto">
        <nav className="flex flex-col md:flex-row justify-between items-center mb-16 gap-8">
          <EKLogo className="h-16 w-auto drop-shadow-sm" />
          <div className="flex items-center gap-4">
            <button onClick={() => setView('admin')} className="p-3 text-slate-400 hover:text-blue-600 hover:bg-white rounded-2xl transition-all shadow-sm border border-transparent hover:border-slate-100"><Users size={24}/></button>
            <div className="h-10 w-px bg-slate-200 hidden md:block"></div>
            <div className="hidden md:flex flex-col items-end">
              <div className="flex items-center gap-2 text-blue-600 font-black text-[10px] uppercase tracking-tighter"><ShieldCheck size={14} /> Certified R&D Consulting</div>
              <span className="text-slate-400 text-[9px] font-bold uppercase tracking-widest mt-0.5">Άρθρο 22Α Compliance</span>
            </div>
          </div>
        </nav>

        {firebaseError && (
            <div className="mb-8 p-4 bg-amber-50 border border-amber-200 rounded-2xl text-amber-700 text-[10px] font-bold uppercase tracking-wider flex items-center gap-2">
                <AlertTriangle size={14} /> Demo Mode: Η σύνδεση με τη βάση δεδομένων δεν είναι ενεργή.
            </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
          <div className="lg:col-span-8 space-y-8">
            <section className="bg-white rounded-[2.5rem] shadow-sm border border-slate-200 overflow-hidden">
              <div className="bg-slate-50 p-6 border-b border-slate-100">
                <h3 className="text-sm font-black uppercase text-slate-400 tracking-widest flex items-center gap-2"><ShieldCheck size={18} className="text-blue-600" /> 1. Προφίλ Επιχείρησης</h3>
              </div>
              <div className="p-8">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {[
                    { id: 'standard', label: 'Τυπική', bonus: '100%', desc: 'Βασική προσαύξηση' },
                    { id: 'collaboration', label: 'Συνεργασία', bonus: '150%', desc: 'Startups / ΑΕΙ' }
                  ].map(opt => (
                    <button key={opt.id} type="button" onClick={() => setProfile(opt.id)} className={`p-6 rounded-3xl border-2 text-left transition-all ${profile === opt.id ? 'border-blue-600 bg-blue-50 shadow-lg' : 'border-slate-100 bg-white'}`}>
                      <span className="text-sm font-black block">{opt.label}</span>
                      <span className="text-2xl font-black text-blue-600 mt-1 block">+{opt.bonus}</span>
                      <span className="text-[10px] font-bold text-slate-400 uppercase mt-2 block">{opt.desc}</span>
                    </button>
                  ))}
                  <div className="flex flex-col gap-2">
                    <button type="button" onClick={() => setIsSME(!isSME)} className={`p-4 rounded-2xl border-2 text-left transition-all ${isSME ? 'border-blue-600 bg-blue-50' : 'border-slate-100'}`}>
                        <span className="text-xs font-black block uppercase tracking-tighter">Είναι ΜΜΕ</span>
                    </button>
                    {isSME && (
                        <button type="button" onClick={() => setIsHighIntensity(!isHighIntensity)} className={`p-4 rounded-2xl border-2 text-left transition-all ${isHighIntensity ? 'border-blue-600 bg-blue-50' : 'border-slate-100'}`}>
                            <span className="text-[10px] font-black block uppercase">Υψηλή Ένταση (200%)</span>
                        </button>
                    )}
                  </div>
                </div>
                <div className="mt-6 flex items-center gap-3 p-4 bg-slate-50 rounded-2xl border border-slate-100">
                   <input type="checkbox" id="isIncreasing" checked={isIncreasing} onChange={(e) => setIsIncreasing(e.target.checked)} className="w-5 h-5 text-blue-600 rounded-lg cursor-pointer" />
                  <label htmlFor="isIncreasing" className="text-xs font-bold text-slate-600 cursor-pointer italic underline">Bonus +15% (Υπέρβαση μέσου όρου προηγούμενης διετίας)</label>
                </div>
              </div>
            </section>

            <section className="bg-white rounded-[2.5rem] shadow-sm border border-slate-200 overflow-hidden">
              <div className="bg-slate-50 p-6 border-b border-slate-100 flex justify-between items-center">
                <h3 className="text-sm font-black uppercase text-slate-400 tracking-widest flex items-center gap-2"><TrendingUp size={18} className="text-blue-600" /> 2. Ανάλυση Δαπανών</h3>
                <button type="button" onClick={() => setExpenses({ personnelResearch: 0, personnelAdmin: 0, externalPartners: 0, depreciation: 0, travel: 0, consumables: 0, innovation: 0 })} className="text-[10px] font-black text-slate-400 hover:text-red-500 flex items-center gap-1 transition-colors"><RefreshCcw size={12} /> CLEAR</button>
              </div>
              <div className="p-8 space-y-10">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                  <InputField label="Ερευνητικό Προσωπικό" name="personnelResearch" value={expenses.personnelResearch} onChange={handleInput} icon={Users} />
                  <div>
                    <InputField label="Διοικητικό / Τεχνικό" name="personnelAdmin" value={expenses.personnelAdmin} onChange={handleInput} icon={Briefcase} />
                    {results.adminViolation && <p className="mt-2 text-[10px] font-black text-red-500 uppercase italic flex items-center gap-1"><AlertTriangle size={12} /> Περιορισμός 20%</p>}
                  </div>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                  <InputField label="Υπεργολαβίες / Συνεργάτες" name="externalPartners" value={expenses.externalPartners} onChange={handleInput} icon={Users} />
                  <InputField label="Δαπάνες Καινοτομίας" name="innovation" value={expenses.innovation} onChange={handleInput} icon={FlaskConical} />
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  <InputField label="Αποσβέσεις Παγίων" name="depreciation" value={expenses.depreciation} onChange={handleInput} icon={Building2} />
                  <InputField label="Μετακινήσεις" name="travel" value={expenses.travel} onChange={handleInput} icon={Plane} />
                  <InputField label="Αναλώσιμα" name="consumables" value={expenses.consumables} onChange={handleInput} icon={Euro} />
                </div>
              </div>
            </section>
          </div>

          <div className="lg:col-span-4 space-y-8">
            <div className="sticky top-8 space-y-8">
              <div className="bg-slate-900 text-white rounded-[3rem] p-10 shadow-2xl relative overflow-hidden group">
                <div className="absolute top-0 right-0 w-48 h-48 bg-blue-600/20 rounded-full blur-[80px] -mr-20 -mt-20"></div>
                <div className="relative z-10 space-y-10">
                  <span className="text-[10px] font-black text-blue-500 uppercase tracking-[0.3em]">Net Tax Benefit</span>
                  <div className="text-center">
                    <p className="text-slate-400 text-[10px] font-black uppercase tracking-widest">Φορολογικό Όφελος</p>
                    <p className="text-5xl font-black text-green-400 tracking-tighter">{format(results.taxSaving).replace(',00', '')}</p>
                  </div>
                  <div className="space-y-4 border-t border-slate-800 pt-8 text-xs">
                    <div className="flex justify-between items-center"><span className="text-slate-500 font-bold uppercase">Πιστοποιημένη Βάση</span><span className="font-black text-white">{format(results.base)}</span></div>
                    <div className="flex justify-between items-center"><span className="text-slate-500 font-bold uppercase">Tax Shield (Total)</span><span className="font-black text-blue-400">{format(results.total)}</span></div>
                  </div>
                  <button type="button" onClick={() => setShowLeadForm(true)} className="w-full bg-blue-600 hover:bg-blue-500 text-white font-black py-5 rounded-2xl flex items-center justify-center gap-3 shadow-xl uppercase text-xs tracking-widest">Λήψη Προσφοράς <Send size={16}/></button>
                  <button type="button" onClick={() => window.print()} className="w-full bg-slate-800 text-slate-400 font-bold py-4 rounded-2xl flex items-center justify-center gap-2 hover:bg-slate-700 transition-all text-xs tracking-widest uppercase"><Download size={14} /> Εκτύπωση PDF</button>
                </div>
              </div>

              <div className="bg-white rounded-[2.5rem] p-8 border border-slate-200 shadow-xl shadow-slate-100">
                <h3 className="text-[10px] font-black uppercase text-slate-400 tracking-widest mb-6 flex items-center gap-2"><Euro size={16} className="text-blue-600" /> Αμοιβές EK Investments</h3>
                <div className="space-y-4">
                  <div className="flex justify-between text-xs text-slate-500 font-bold uppercase tracking-tight"><span>Προκαταβολή</span><span className="text-slate-900">{format(fees.setup)}</span></div>
                  <div className="flex justify-between text-xs text-slate-500 font-bold uppercase tracking-tight"><span>Success Fee (5%)</span><span className="text-slate-900">{format(fees.success)}</span></div>
                  <div className="pt-6 border-t border-slate-100 flex justify-between items-end font-black text-blue-600"><span className="text-sm uppercase text-slate-900">Σύνολο Αμοιβής</span><span className="text-2xl tracking-tighter">{format(fees.setup + fees.success)}</span></div>
                </div>
              </div>
            </div>
          </div>
        </div>
        <footer className="mt-20 py-12 border-t border-slate-200 text-center text-slate-400 text-[9px] font-bold uppercase tracking-[0.3em]">EK INVESTMENTS &bull; R&D Specialists &copy; 2024</footer>
      </div>

      {showLeadForm && (
        <div className="fixed inset-0 bg-slate-900/80 backdrop-blur-md z-50 flex items-center justify-center p-4">
          <form onSubmit={handleSubmitLead} className="bg-white rounded-[2.5rem] w-full max-w-lg shadow-2xl border border-slate-100 overflow-hidden">
            <div className="bg-blue-900 p-10 text-white text-center relative">
              <button type="button" onClick={() => setShowLeadForm(false)} className="absolute top-6 right-6 text-2xl font-light hover:rotate-90 transition-transform">&times;</button>
              <h2 className="text-2xl font-black tracking-tight">Προσφορά & Προαξιολόγηση</h2>
              <p className="text-blue-200 text-xs mt-2 font-medium italic underline">Κόστος Προαξιολόγησης: {fees.preAssessment}€</p>
            </div>
            <div className="p-10 space-y-4">
              <input required placeholder="Ονοματεπώνυμο" name="fullName" value={leadInfo.fullName} onChange={handleLeadInput} className="w-full p-4 bg-slate-50 border border-slate-200 rounded-2xl outline-none focus:ring-4 focus:ring-blue-500/10 font-semibold text-sm transition-all" />
              <input required placeholder="Εταιρεία" name="company" value={leadInfo.company} onChange={handleLeadInput} className="w-full p-4 bg-slate-50 border border-slate-200 rounded-2xl outline-none focus:ring-4 focus:ring-blue-500/10 font-semibold text-sm transition-all" />
              <div className="grid grid-cols-2 gap-4">
                  <input required placeholder="ΚΑΔ" name="kad" value={leadInfo.kad} onChange={handleLeadInput} className="w-full p-4 bg-slate-50 border border-slate-200 rounded-2xl outline-none focus:ring-4 focus:ring-blue-500/10 font-semibold text-sm transition-all" />
                  <input required placeholder="Αρ. ΓΕΜΗ" name="gemi" value={leadInfo.gemi} onChange={handleLeadInput} className="w-full p-4 bg-slate-50 border border-slate-200 rounded-2xl outline-none focus:ring-4 focus:ring-blue-500/10 font-semibold text-sm transition-all" />
              </div>
              <input required type="email" placeholder="Email" name="email" value={leadInfo.email} onChange={handleLeadInput} className="w-full p-4 bg-slate-50 border border-slate-200 rounded-2xl outline-none focus:ring-4 focus:ring-blue-500/10 font-semibold text-sm transition-all" />
              <input required type="tel" placeholder="Τηλέφωνο" name="phone" value={leadInfo.phone} onChange={handleLeadInput} className="w-full p-4 bg-slate-50 border border-slate-200 rounded-2xl outline-none focus:ring-4 focus:ring-blue-500/10 font-semibold text-sm transition-all" />
              
              <div className="p-4 bg-blue-50 border border-blue-100 rounded-2xl">
                  <p className="text-[10px] text-blue-700 font-bold leading-tight">
                      * Με την επιβεβαίωση θα σας αποσταλεί προσχέδιο σύμβασης και οδηγίες για την καταβολή του ποσού προαξιολόγησης (250€).
                  </p>
              </div>

              <button disabled={loading} type="submit" className="w-full py-5 bg-blue-600 text-white font-black rounded-2xl shadow-xl uppercase text-xs tracking-widest">{loading ? <Loader2 className="animate-spin" size={20}/> : "ΕΠΙΒΕΒΑΙΩΣΗ ΕΝΔΙΑΦΕΡΟΝΤΟΣ"}</button>
            </div>
          </form>
        </div>
      )}

      {submitted && (
        <div className="fixed inset-0 bg-white/95 backdrop-blur-xl z-[60] flex flex-col items-center justify-center text-center p-6">
          <CheckCircle2 size={56} className="text-green-600 mb-8" />
          <h2 className="text-4xl font-black text-slate-900 tracking-tight uppercase">Ευχαριστούμε!</h2>
          <p className="text-slate-500 mt-4 text-lg font-medium max-w-sm">Η προσφορά σας καταχωρήθηκε. Ένας εκπρόσωπος της EK Investments θα επικοινωνήσει μαζί σας.</p>
          <button type="button" onClick={() => setSubmitted(false)} className="mt-12 px-12 py-4 bg-slate-900 text-white rounded-2xl font-black shadow-xl uppercase tracking-widest text-[10px]">Επιστροφή</button>
        </div>
      )}
    </div>
  );
};

export default App;