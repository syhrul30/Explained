import { useState, useEffect, useRef } from 'react';
import { GoogleGenAI } from '@google/genai';
import Markdown from 'react-markdown';
import { marked } from 'marked';
import JSZip from 'jszip';
import { 
  BookOpen, Sparkles, Loader2, RefreshCw, Plus, Trash2, 
  Copy, Download, AlignLeft, ListTree, Settings2, X,
  Maximize, Minimize, Book, ChevronDown, Sun, Moon, Palette,
  Lock, Eye, EyeOff, Type
} from 'lucide-react';

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

const TONE_PROMPTS: Record<string, string> = {
  edukasi: "Gunakan bahasa yang mudah dipahami orang awam, edukatif, terstruktur, dan gunakan analogi sehari-hari yang relevan.",
  fun: "Gunakan bahasa yang santai, asyik, sedikit gaul, humoris, dan sangat interaktif seolah sedang mengobrol dengan teman.",
  sokratik: "Gunakan pendekatan Sokratik: awali dengan pertanyaan yang memancing rasa ingin tahu, lalu jawab secara bertahap seolah mengajak pembaca berpikir bersama.",
  storytelling: "Kemas penjelasan ini dalam bentuk cerita atau narasi fiksi ringan yang mengilustrasikan konsep sains tersebut agar lebih membekas di ingatan."
};

interface Segment {
  id: string;
  title: string;
  content: string;
}

interface GlossaryItem {
  word: string;
  explanation: string;
  imageUrl?: string;
  isImageLoading?: boolean;
  isRegenerating?: boolean;
  isInitialLoading?: boolean;
}

const PALETTES = [
  { name: 'Sunset', start: '#431407', end: '#09090b', accent: '#ea580c', accentHover: '#f97316' },
  { name: 'Ocean', start: '#082f49', end: '#09090b', accent: '#0284c7', accentHover: '#0ea5e9' },
  { name: 'Forest', start: '#064e3b', end: '#09090b', accent: '#10b981', accentHover: '#34d399' },
  { name: 'Royal', start: '#3b0764', end: '#09090b', accent: '#9333ea', accentHover: '#a855f7' },
  { name: 'Berry', start: '#831843', end: '#09090b', accent: '#e11d48', accentHover: '#f43f5e' },
  { name: 'Midnight', start: '#172554', end: '#09090b', accent: '#3b82f6', accentHover: '#60a5fa' },
  { name: 'Emerald', start: '#022c22', end: '#09090b', accent: '#059669', accentHover: '#10b981' },
  { name: 'Amber', start: '#451a03', end: '#09090b', accent: '#d97706', accentHover: '#f59e0b' },
  { name: 'Rose', start: '#4c0519', end: '#09090b', accent: '#be123c', accentHover: '#e11d48' },
  { name: 'Slate', start: '#0f172a', end: '#09090b', accent: '#475569', accentHover: '#64748b' },
];

export default function App() {
  const [isSegmented, setIsSegmented] = useState(false);
  const [singleText, setSingleText] = useState('');
  const [segments, setSegments] = useState<Segment[]>([{ id: '1', title: 'Pendahuluan', content: '' }]);
  
  const [model, setModel] = useState('gemini-3-flash-preview');
  const [tone, setTone] = useState('edukasi');

  const [blogContent, setBlogContent] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  
  const [glossary, setGlossary] = useState<Record<string, GlossaryItem>>({});
  const [clickedTerms, setClickedTerms] = useState<Set<string>>(new Set());
  const [activeTermId, setActiveTermId] = useState<string | null>(null);
  
  const [regenModel, setRegenModel] = useState(model);
  const [regenTone, setRegenTone] = useState(tone);
  const [isFocusMode, setIsFocusMode] = useState(false);
  const [isExportOpen, setIsExportOpen] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const exportDropdownRef = useRef<HTMLDivElement>(null);
  
  const [isDarkMode, setIsDarkMode] = useState(true);
  const [currentPalette, setCurrentPalette] = useState(0);

  const [isAuthenticated, setIsAuthenticated] = useState(() => {
    return localStorage.getItem('isAuth') === 'true';
  });
  const [passwordInput, setPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loginError, setLoginError] = useState('');

  // Font Customization State
  const [fontSize, setFontSize] = useState(3); // 1-5
  const [fontFamily, setFontFamily] = useState('default'); // 'default', 'merriweather', 'crimson'
  const [isAppearanceOpen, setIsAppearanceOpen] = useState(false);
  const appearanceRef = useRef<HTMLDivElement>(null);

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    if (passwordInput === 'eksplainerjaya') {
      setIsAuthenticated(true);
      localStorage.setItem('isAuth', 'true');
    } else {
      setLoginError('Kode sandi salah!');
    }
  };

  const handleLogout = () => {
    setIsAuthenticated(false);
    localStorage.removeItem('isAuth');
  };

  useEffect(() => {
    // Set random palette on load
    const randomPalette = Math.floor(Math.random() * PALETTES.length);
    setCurrentPalette(randomPalette);
    applyTheme(true, randomPalette);

    const handleClickOutside = (event: MouseEvent) => {
      if (appearanceRef.current && !appearanceRef.current.contains(event.target as Node)) {
        setIsAppearanceOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const applyTheme = (dark: boolean, paletteIndex: number) => {
    const root = document.documentElement;
    const p = PALETTES[paletteIndex];
    
    if (dark) {
      root.style.setProperty('--accent', p.accent);
      root.style.setProperty('--accent-hover', p.accentHover);
      root.style.setProperty('--surface', '#18181b');
      root.style.setProperty('--surface-hover', '#27272a');
      root.style.setProperty('--border', '#27272a');
      root.style.setProperty('--text-main', '#f4f4f5');
      root.style.setProperty('--text-muted', '#a1a1aa');
      root.style.setProperty('--bg-start', p.start);
      root.style.setProperty('--bg-end', p.end);
    } else {
      root.style.setProperty('--accent', p.accent);
      root.style.setProperty('--accent-hover', p.accentHover);
      root.style.setProperty('--surface', '#ffffff');
      root.style.setProperty('--surface-hover', '#f4f4f5');
      root.style.setProperty('--border', '#e4e4e7');
      root.style.setProperty('--text-main', '#18181b');
      root.style.setProperty('--text-muted', '#52525b');
      // Lighter gradient for light mode
      root.style.setProperty('--bg-start', p.start.replace('09090b', 'ffffff').replace('0', 'f')); // Simple hack for light mode colors, better to define explicit light palettes if needed
      root.style.setProperty('--bg-end', '#f8fafc');
    }
  };

  const toggleTheme = () => {
    const newDark = !isDarkMode;
    setIsDarkMode(newDark);
    applyTheme(newDark, currentPalette);
  };

  const changePalette = () => {
    const next = (currentPalette + 1) % PALETTES.length;
    setCurrentPalette(next);
    applyTheme(isDarkMode, next);
  };

  const addSegment = () => {
    setSegments([...segments, { id: Date.now().toString(), title: `Bagian ${segments.length + 1}`, content: '' }]);
  };

  const removeSegment = (id: string) => {
    setSegments(segments.filter(s => s.id !== id));
  };

  const updateSegment = (id: string, field: keyof Segment, value: string) => {
    setSegments(segments.map(s => s.id === id ? { ...s, [field]: value } : s));
  };

  const generateExplainer = async () => {
    if (!isSegmented && !singleText.trim()) return;
    if (isSegmented && !segments.some(s => s.content.trim())) return;
    
    setIsLoading(true);
    setError('');
    setBlogContent('');
    setActiveTermId(null);
    let currentContent = '';

    const termInstruction = `PENTING UNTUK GLOSARIUM: 
Setiap kali Anda menggunakan istilah ilmiah/asing, formatlah langsung sebagai link markdown biasa dengan awalan '#term-'.
Contoh BENAR: "Proses [fotosintesis](#term-fotosintesis) terjadi pada daun."
Contoh SALAH: "\`[fotosintesis](#term-fotosintesis)\`" (JANGAN gunakan backtick/format code!)
Contoh SALAH: "\\[fotosintesis\\]\\(#term-fotosintesis\\)" (JANGAN di-escape!)
Tulis menyatu dalam kalimat tanpa tanda kutip atau backtick.`;

    try {
      if (!isSegmented) {
        const prompt = `Anda adalah seorang komunikator sains ahli. Tugas Anda adalah menjelaskan teks sains berikut menjadi artikel blog yang menarik.
        
Pendekatan/Gaya Bahasa: ${TONE_PROMPTS[tone]}

${termInstruction}

Teks sains:
${singleText}

Format output dalam Markdown. Berikan Judul Utama (Heading 1) di awal, lalu gunakan subjudul (Heading 2) untuk struktur penjelasan.`;
        
        const response = await ai.models.generateContentStream({
          model: model,
          contents: prompt,
        });

        for await (const chunk of response) {
          currentContent += chunk.text;
          setBlogContent(currentContent);
        }
      } else {
        // Segmented Mode
        const activeSegments = segments.filter(s => s.content.trim());
        
        for (let i = 0; i < activeSegments.length; i++) {
          const seg = activeSegments[i];
          const isFirst = i === 0;
          const isLast = i === activeSegments.length - 1;

          const prompt = `Anda adalah komunikator sains ahli. Anda sedang menulis artikel blog panjang secara bertahap (per segmen) agar tidak ada detail yang terlewat.
Ini adalah Segmen ke-${i + 1} dari total ${activeSegments.length} segmen.
Judul/Fokus Segmen ini: "${seg.title}"

Pendekatan/Gaya Bahasa: ${TONE_PROMPTS[tone]}

${termInstruction}

Teks sains untuk segmen ini:
${seg.content}

Instruksi:
1. Jelaskan HANYA materi pada teks segmen ini. Jangan menyimpulkan keseluruhan artikel jika ini bukan segmen terakhir.
2. ${isFirst ? 'Berikan Judul Utama Artikel (Heading 1) di awal, lalu mulai penjelasan segmen pertama.' : 'Gunakan Heading 2 untuk judul segmen ini.'}
3. ${isLast ? 'Di akhir penjelasan segmen ini, berikan kesimpulan penutup untuk seluruh artikel.' : 'Akhiri penjelasan segmen ini dengan transisi yang mengalir ke bagian selanjutnya.'}
4. Format output dalam Markdown.`;

          const response = await ai.models.generateContentStream({
            model: model,
            contents: prompt,
          });

          for await (const chunk of response) {
            currentContent += chunk.text;
            setBlogContent(currentContent);
          }
          
          if (!isLast) {
            currentContent += '\n\n---\n\n';
            setBlogContent(currentContent);
          }
        }
      }

      // Reset glossary when generating new explainer
      setGlossary({});
      setClickedTerms(new Set());

    } catch (err) {
      console.error(err);
      setError('Terjadi kesalahan. Pastikan kuota model belum habis atau coba model lain.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleTermClick = (termId: string, exactWord: string) => {
    setClickedTerms(prev => new Set(prev).add(termId));
    setActiveTermId(termId);
    setRegenModel(model);
    setRegenTone(tone);
    
    if (!glossary[termId]) {
      setGlossary(prev => ({
        ...prev,
        [termId]: {
          word: exactWord,
          explanation: '',
        }
      }));
    }
  };

  const loadExplanation = async (termId: string, exactWord: string, withImage: boolean) => {
    setGlossary(prev => ({ ...prev, [termId]: { ...prev[termId], isInitialLoading: true, isImageLoading: withImage } }));
    
    try {
      const textPrompt = `Jelaskan arti kata/istilah "${exactWord}" secara spesifik berdasarkan konteks artikel berikut. 
Penjelasan harus singkat (maksimal 2 paragraf).
Pendekatan/Gaya Bahasa: ${TONE_PROMPTS[regenTone]}
Konteks artikel:
${blogContent.substring(0, 3000)}`;

      const textPromise = ai.models.generateContent({
        model: regenModel,
        contents: textPrompt,
      });

      let imagePromise = null;
      if (withImage) {
        imagePromise = ai.models.generateContent({
          model: 'gemini-2.5-flash-image',
          contents: {
            parts: [{ text: `A simple, clean, educational illustration explaining the scientific concept of: ${exactWord}. Flat design, vector style, easy to understand.` }]
          },
          config: {
            imageConfig: {
              aspectRatio: "16:9"
            }
          }
        }).catch(err => {
          console.error("Image generation failed:", err);
          return null;
        });
      }

      const [textRes, imageRes] = await Promise.all([textPromise, imagePromise]);
      
      let imageUrl = '';
      if (imageRes) {
        for (const part of imageRes.candidates?.[0]?.content?.parts || []) {
          if (part.inlineData) {
            imageUrl = `data:${part.inlineData.mimeType};base64,${part.inlineData.data}`;
            break;
          }
        }
      }

      setGlossary(prev => ({
        ...prev,
        [termId]: {
          ...prev[termId],
          explanation: textRes.text || 'Penjelasan tidak tersedia.',
          imageUrl: imageUrl || prev[termId].imageUrl,
          isInitialLoading: false,
          isImageLoading: false
        }
      }));
    } catch (err) {
      console.error(err);
      setGlossary(prev => ({
        ...prev,
        [termId]: {
          ...prev[termId],
          explanation: 'Gagal memuat penjelasan.',
          isInitialLoading: false,
          isImageLoading: false
        }
      }));
    }
  };

  const generateImage = async (termId: string, exactWord: string) => {
    setGlossary(prev => ({ ...prev, [termId]: { ...prev[termId], isImageLoading: true } }));
    try {
      const imageRes = await ai.models.generateContent({
        model: 'gemini-2.5-flash-image',
        contents: {
          parts: [{ text: `A simple, clean, educational illustration explaining the scientific concept of: ${exactWord}. Flat design, vector style, easy to understand.` }]
        },
        config: {
          imageConfig: {
            aspectRatio: "16:9"
          }
        }
      });
      
      let imageUrl = '';
      for (const part of imageRes.candidates?.[0]?.content?.parts || []) {
        if (part.inlineData) {
          imageUrl = `data:${part.inlineData.mimeType};base64,${part.inlineData.data}`;
          break;
        }
      }
      setGlossary(prev => ({ ...prev, [termId]: { ...prev[termId], imageUrl, isImageLoading: false } }));
    } catch (err) {
      console.error(err);
      setGlossary(prev => ({ ...prev, [termId]: { ...prev[termId], isImageLoading: false } }));
      alert('Gagal membuat gambar.');
    }
  };

  const regenerateExplanation = async (termId: string, exactWord: string) => {
    setGlossary(prev => ({ ...prev, [termId]: { ...prev[termId], isRegenerating: true } }));
    try {
      const textPrompt = `Jelaskan arti kata/istilah "${exactWord}" secara spesifik berdasarkan konteks artikel berikut. 
Penjelasan harus singkat (maksimal 2 paragraf).
Pendekatan/Gaya Bahasa: ${TONE_PROMPTS[regenTone]}
Konteks artikel:
${blogContent.substring(0, 3000)}`;

      const textRes = await ai.models.generateContent({
        model: regenModel,
        contents: textPrompt,
      });

      setGlossary(prev => ({
        ...prev,
        [termId]: {
          ...prev[termId],
          explanation: textRes.text || 'Penjelasan tidak tersedia.',
          isRegenerating: false
        }
      }));
    } catch (err) {
      console.error(err);
      setGlossary(prev => ({ ...prev, [termId]: { ...prev[termId], isRegenerating: false } }));
      alert('Gagal meregenerasi penjelasan.');
    }
  };

  const copyToClipboard = () => {
    navigator.clipboard.writeText(blogContent);
    alert('Teks berhasil disalin ke clipboard!');
  };

  const downloadEpub = async () => {
    if (!blogContent) return;
    setIsExporting(true);
    try {
      const htmlContent = await marked.parse(blogContent);
      const zip = new JSZip();
      
      // mimetype - MUST be first and uncompressed
      zip.file("mimetype", "application/epub+zip", { compression: "STORE" });
      
      // META-INF/container.xml
      const containerXml = `<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>
  </rootfiles>
</container>`;
      zip.folder("META-INF")?.file("container.xml", containerXml);
      
      // OEBPS/content.opf
      const bookId = `urn:uuid:${Math.random().toString(36).substring(2, 15)}`;
      const contentOpf = `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" unique-identifier="BookId" version="3.0">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:title>Eksplainer Sains</dc:title>
    <dc:language>id</dc:language>
    <dc:identifier id="BookId">${bookId}</dc:identifier>
    <meta property="dcterms:modified">${new Date().toISOString().split('.')[0]}Z</meta>
  </metadata>
  <manifest>
    <item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>
    <item id="style" href="style.css" media-type="text/css"/>
    <item id="content" href="content.xhtml" media-type="application/xhtml+xml"/>
  </manifest>
  <spine toc="ncx">
    <itemref idref="content"/>
  </spine>
</package>`;
      const oebps = zip.folder("OEBPS");
      oebps?.file("content.opf", contentOpf);
      
      // OEBPS/toc.ncx
      const tocNcx = `<?xml version="1.0" encoding="UTF-8"?>
<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1">
  <head>
    <meta name="dtb:uid" content="${bookId}"/>
    <meta name="dtb:depth" content="1"/>
    <meta name="dtb:totalPageCount" content="0"/>
    <meta name="dtb:maxPageNumber" content="0"/>
  </head>
  <docTitle>
    <text>Eksplainer Sains</text>
  </docTitle>
  <navMap>
    <navPoint id="navPoint-1" playOrder="1">
      <navLabel>
        <text>Konten</text>
      </navLabel>
      <content src="content.xhtml"/>
    </navPoint>
  </navMap>
</ncx>`;
      oebps?.file("toc.ncx", tocNcx);
      
      // OEBPS/style.css
      const styleCss = `
        body { font-family: sans-serif; line-height: 1.6; padding: 1em; background: white; color: black; }
        h1, h2, h3 { font-family: serif; color: black; }
        code { font-family: monospace; background-color: #f4f4f4; padding: 2px 4px; border-radius: 4px; }
        pre { background-color: #f4f4f4; padding: 1em; border-radius: 4px; overflow-x: auto; }
        blockquote { border-left: 4px solid #ccc; margin-left: 0; padding-left: 1em; font-style: italic; }
      `;
      oebps?.file("style.css", styleCss);
      
      // OEBPS/content.xhtml
      // Convert HTML to XHTML (basic cleanup)
      let xhtmlContent = htmlContent
        .replace(/<br>/g, '<br/>')
        .replace(/<hr>/g, '<hr/>')
        .replace(/<img([^>]+)>/g, '<img$1/>')
        .replace(/&nbsp;/g, '&#160;');
        
      const contentXhtml = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops">
<head>
  <title>Eksplainer Sains</title>
  <link rel="stylesheet" type="text/css" href="style.css"/>
</head>
<body>
  <section epub:type="chapter">
    ${xhtmlContent}
  </section>
</body>
</html>`;
      oebps?.file("content.xhtml", contentXhtml);
      
      // Generate and download
      const content = await zip.generateAsync({ type: "blob", mimeType: "application/epub+zip" });
      const url = URL.createObjectURL(content);
      const a = document.createElement("a");
      a.href = url;
      a.download = "Eksplainer_Sains.epub";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error('Gagal membuat file EPUB', err);
      alert('Gagal membuat file EPUB: ' + (err instanceof Error ? err.message : 'Terjadi kesalahan'));
    } finally {
      setIsExporting(false);
    }
  };

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 transition-colors duration-500">
        <div className="w-full max-w-md bg-surface border border-border rounded-[2.5rem] p-10 shadow-2xl space-y-8 animate-in fade-in zoom-in duration-500">
          <div className="flex flex-col items-center text-center space-y-4">
            <div className="w-16 h-16 bg-accent text-white rounded-full flex items-center justify-center shadow-lg transition-colors duration-500">
              <Sparkles className="w-8 h-8" />
            </div>
            <div>
              <h1 className="font-serif text-3xl font-semibold tracking-tight text-text-main">Eksplainer Sains <span className="text-sm font-sans opacity-50">v2.0.2</span></h1>
              <p className="text-xs font-bold text-text-muted uppercase tracking-widest mt-1">Akses Terbatas</p>
            </div>
          </div>

          <form onSubmit={handleLogin} className="space-y-6">
            <div className="space-y-2">
              <label className="text-xs font-medium text-text-muted uppercase tracking-wider ml-1">Kode Sandi</label>
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  placeholder="Masukkan kode sandi..."
                  className="w-full bg-surface-hover border border-border rounded-2xl p-4 pl-12 pr-12 text-text-main focus:border-accent outline-none transition-all"
                  autoFocus
                />
                <Lock className="w-5 h-5 text-text-muted absolute left-4 top-1/2 -translate-y-1/2" />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-4 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-main transition-colors"
                >
                  {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                </button>
              </div>
              {loginError && <p className="text-red-400 text-xs ml-1 animate-pulse">{loginError}</p>}
            </div>

            <button
              type="submit"
              className="w-full py-4 bg-accent hover:bg-accent-hover text-white rounded-2xl font-medium flex items-center justify-center gap-3 transition-all active:scale-[0.98] shadow-lg"
            >
              Masuk ke Aplikasi
            </button>
          </form>
          
          <p className="text-center text-[10px] text-text-muted uppercase tracking-widest">
            © 2026 Eksplainer Sains
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen font-sans selection:bg-accent/30 transition-colors duration-500">
      {/* Header */}
      <header className="border-b border-border bg-surface/80 backdrop-blur-md sticky top-0 z-20 transition-colors duration-500">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-accent text-white rounded-full flex items-center justify-center shadow-sm transition-colors duration-500">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h1 className="font-serif text-2xl font-semibold tracking-tight text-text-main">Eksplainer Sains <span className="text-xs font-sans opacity-50">v2.0.2</span></h1>
              <p className="text-[10px] font-bold text-text-muted uppercase tracking-widest">Untuk Orang Awam</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button 
              onClick={changePalette}
              className="p-2 text-text-muted hover:text-text-main hover:bg-surface-hover rounded-full transition-colors"
              title="Ganti Tema Warna"
            >
              <Palette className="w-5 h-5" />
            </button>
            <button 
              onClick={toggleTheme}
              className="p-2 text-text-muted hover:text-text-main hover:bg-surface-hover rounded-full transition-colors"
              title={isDarkMode ? "Mode Terang" : "Mode Gelap"}
            >
              {isDarkMode ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
            </button>
            <button 
              onClick={handleLogout}
              className="p-2 text-text-muted hover:text-red-400 hover:bg-red-400/10 rounded-full transition-colors"
              title="Keluar"
            >
              <Lock className="w-5 h-5" />
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-6 py-12 grid gap-12 lg:grid-cols-[1fr_1.5fr] items-start">
        {/* Input Section */}
        <div className="space-y-8 lg:sticky lg:top-28">
          <div className="space-y-3">
            <h2 className="font-serif text-4xl font-medium leading-tight text-text-main">
              Ubah teks rumit jadi mudah dipahami.
            </h2>
            <p className="text-text-muted text-lg leading-relaxed">
              Pilih mode input, sesuaikan pengaturan AI, dan biarkan kami merangkumnya untuk Anda.
            </p>
          </div>

          {/* Settings Panel */}
          <div className="bg-surface border border-border rounded-2xl p-5 space-y-4 transition-colors duration-500">
            <div className="flex items-center gap-2 text-text-main font-medium mb-2">
              <Settings2 className="w-4 h-4" /> Pengaturan AI
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-xs font-medium text-text-muted uppercase tracking-wider">Model AI</label>
                <select 
                  value={model} 
                  onChange={e => setModel(e.target.value)} 
                  className="w-full bg-surface-hover border border-border rounded-xl p-3 text-sm text-text-main focus:border-accent outline-none appearance-none transition-colors duration-500"
                >
                  <option value="gemini-3-flash-preview">Gemini 3 Flash (Cepat)</option>
                  <option value="gemini-3.1-pro-preview">Gemini 3.1 Pro (Akurat)</option>
                  <option value="gemini-3-pro-preview">Gemini 3 Pro (Versi Sebelumnya)</option>
                  <option value="gemini-2.5-flash-preview">Gemini 2.5 Flash (Alternatif)</option>
                </select>
              </div>
              <div className="space-y-2">
                <label className="text-xs font-medium text-text-muted uppercase tracking-wider">Gaya Bahasa</label>
                <select 
                  value={tone} 
                  onChange={e => setTone(e.target.value)} 
                  className="w-full bg-surface-hover border border-border rounded-xl p-3 text-sm text-text-main focus:border-accent outline-none appearance-none transition-colors duration-500"
                >
                  <option value="edukasi">Edukasi Awam (Default)</option>
                  <option value="fun">Fun & Santai</option>
                  <option value="sokratik">Sokratik (Tanya Jawab)</option>
                  <option value="storytelling">Bercerita (Storytelling)</option>
                </select>
              </div>
            </div>
          </div>

          {/* Input Mode Toggle */}
          <div className="flex p-1 bg-surface rounded-xl border border-border transition-colors duration-500">
            <button
              onClick={() => setIsSegmented(false)}
              className={`flex-1 py-2.5 text-sm font-medium rounded-lg flex items-center justify-center gap-2 transition-colors ${!isSegmented ? 'bg-surface-hover text-text-main shadow-sm' : 'text-text-muted hover:text-text-main'}`}
            >
              <AlignLeft className="w-4 h-4" /> Teks Utuh
            </button>
            <button
              onClick={() => setIsSegmented(true)}
              className={`flex-1 py-2.5 text-sm font-medium rounded-lg flex items-center justify-center gap-2 transition-colors ${isSegmented ? 'bg-surface-hover text-text-main shadow-sm' : 'text-text-muted hover:text-text-main'}`}
            >
              <ListTree className="w-4 h-4" /> Bersegmen
            </button>
          </div>

          {/* Input Area */}
          <div className="space-y-4">
            {!isSegmented ? (
              <div className="relative">
                <textarea
                  value={singleText}
                  onChange={(e) => setSingleText(e.target.value)}
                  placeholder="Tempelkan paragraf atau artikel sains di sini..."
                  className="w-full h-72 p-6 rounded-2xl border border-border bg-surface shadow-sm focus:border-accent focus:ring-1 focus:ring-accent outline-none transition-all resize-none text-lg leading-relaxed placeholder:text-text-muted text-text-main"
                />
                {singleText && !isLoading && (
                  <button
                    onClick={() => setSingleText('')}
                    className="absolute top-4 right-4 p-2 text-text-muted hover:text-text-main hover:bg-surface-hover rounded-full transition-colors"
                    title="Hapus teks"
                  >
                    <RefreshCw className="w-4 h-4" />
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-4 max-h-[500px] overflow-y-auto pr-2 custom-scrollbar">
                {segments.map((seg, idx) => (
                  <div key={seg.id} className="p-5 bg-surface border border-border rounded-2xl space-y-4 relative group transition-all focus-within:border-accent/50">
                    <div className="flex items-center justify-between gap-4">
                      <div className="flex-1 flex items-center gap-3">
                        <span className="flex items-center justify-center w-6 h-6 rounded-full bg-surface-hover text-xs font-medium text-text-muted">
                          {idx + 1}
                        </span>
                        <input 
                          value={seg.title}
                          onChange={(e) => updateSegment(seg.id, 'title', e.target.value)}
                          placeholder="Judul Segmen (opsional)"
                          className="bg-transparent border-none text-text-main font-medium focus:ring-0 p-0 w-full placeholder:text-text-muted outline-none"
                        />
                      </div>
                      {segments.length > 1 && (
                        <button 
                          onClick={() => removeSegment(seg.id)} 
                          className="text-text-muted hover:text-red-400 transition-colors p-1"
                          title="Hapus segmen"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                    <textarea
                      value={seg.content}
                      onChange={(e) => updateSegment(seg.id, 'content', e.target.value)}
                      placeholder="Tempelkan teks bagian ini..."
                      className="w-full h-32 bg-surface-hover border border-border rounded-xl p-4 text-text-main focus:border-accent focus:ring-1 focus:ring-accent outline-none resize-none placeholder:text-text-muted transition-colors duration-500"
                    />
                  </div>
                ))}
                <button 
                  onClick={addSegment} 
                  className="w-full py-4 border border-dashed border-border text-text-muted rounded-2xl hover:bg-surface hover:text-text-main hover:border-text-muted transition-all flex items-center justify-center gap-2 font-medium"
                >
                  <Plus className="w-5 h-5" /> Tambah Segmen Baru
                </button>
              </div>
            )}
            
            <button
              onClick={generateExplainer}
              disabled={isLoading || (!isSegmented && !singleText.trim()) || (isSegmented && !segments.some(s => s.content.trim()))}
              className="w-full py-4 px-6 bg-accent hover:bg-accent-hover disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-2xl font-medium flex items-center justify-center gap-3 transition-all active:scale-[0.98] shadow-sm"
            >
              {isLoading ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  <span>Menganalisis Teks...</span>
                </>
              ) : (
                <>
                  <BookOpen className="w-5 h-5" />
                  <span>Buat Penjelasan</span>
                </>
              )}
            </button>
          </div>

          {error && (
            <div className="p-4 bg-red-500/10 text-red-400 rounded-2xl text-sm border border-red-500/20 flex items-start gap-3">
              <div className="w-1.5 h-1.5 rounded-full bg-red-500 mt-1.5 shrink-0" />
              <p>{error}</p>
            </div>
          )}
        </div>

        {/* Output Section */}
        <div className={isFocusMode 
          ? "fixed inset-0 z-40 bg-surface flex flex-col animate-in fade-in duration-200 transition-colors duration-500" 
          : "bg-surface rounded-[2rem] shadow-xl border border-border min-h-[600px] relative flex flex-col transition-colors duration-500"
        }>
          {/* Output Header with Actions */}
          <div className="flex items-center justify-between p-6 border-b border-border bg-surface/50 backdrop-blur-sm transition-colors duration-500 relative z-30">
            <h3 className="font-medium text-text-main flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-accent" /> Hasil Penjelasan
            </h3>
            
            <div className="flex items-center gap-2">
              {blogContent && !isLoading && (
                <>
                  <div className="relative" ref={appearanceRef}>
                    <button
                      onClick={() => setIsAppearanceOpen(!isAppearanceOpen)}
                      className="flex items-center gap-2 px-3 py-1.5 text-sm font-medium text-text-main bg-surface-hover hover:bg-border rounded-lg transition-colors"
                      title="Tampilan"
                    >
                      <Type className="w-4 h-4" /> <span className="hidden sm:inline">Tampilan</span>
                    </button>
                    
                    {isAppearanceOpen && (
                      <div className="absolute right-0 mt-2 w-56 max-w-[90vw] bg-surface border border-border rounded-xl shadow-2xl p-4 z-50 animate-in fade-in slide-in-from-top-2 duration-200">
                        <div className="space-y-4">
                          <div className="space-y-2">
                            <label className="text-xs font-medium text-text-muted uppercase tracking-wider">Ukuran Font</label>
                            <input 
                              type="range" 
                              min="1" 
                              max="5" 
                              step="1" 
                              value={fontSize} 
                              onChange={(e) => setFontSize(parseInt(e.target.value))}
                              className="w-full accent-accent h-2 bg-surface-hover rounded-lg appearance-none cursor-pointer"
                            />
                            <div className="flex justify-between text-xs text-text-muted">
                              <span>Kecil</span>
                              <span>Besar</span>
                            </div>
                          </div>
                          
                          <div className="space-y-2">
                            <label className="text-xs font-medium text-text-muted uppercase tracking-wider">Jenis Font</label>
                            <div className="grid grid-cols-1 gap-2">
                              <button 
                                onClick={() => setFontFamily('default')}
                                className={`px-3 py-2 text-sm rounded-lg text-left transition-colors ${fontFamily === 'default' ? 'bg-accent text-white' : 'bg-surface-hover text-text-main hover:bg-border'}`}
                              >
                                Default (Inter/Serif)
                              </button>
                              <button 
                                onClick={() => setFontFamily('merriweather')}
                                className={`px-3 py-2 text-sm rounded-lg text-left font-serif transition-colors ${fontFamily === 'merriweather' ? 'bg-accent text-white' : 'bg-surface-hover text-text-main hover:bg-border'}`}
                                style={{ fontFamily: '"Merriweather", serif' }}
                              >
                                Merriweather
                              </button>
                              <button 
                                onClick={() => setFontFamily('crimson')}
                                className={`px-3 py-2 text-sm rounded-lg text-left font-serif transition-colors ${fontFamily === 'crimson' ? 'bg-accent text-white' : 'bg-surface-hover text-text-main hover:bg-border'}`}
                                style={{ fontFamily: '"Crimson Pro", serif' }}
                              >
                                Crimson Pro
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  <button 
                    onClick={copyToClipboard}
                    className="flex items-center gap-2 px-3 py-1.5 text-sm font-medium text-text-main bg-surface-hover hover:bg-border rounded-lg transition-colors"
                  >
                    <Copy className="w-4 h-4" /> <span className="hidden sm:inline">Salin Teks</span>
                  </button>
                  <div className="flex items-center gap-2">
                    <button 
                      onClick={downloadEpub}
                      disabled={isExporting}
                      className="flex items-center gap-2 px-3 py-1.5 text-sm font-medium text-text-main bg-surface-hover hover:bg-border rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                      title="Unduh EPUB"
                    >
                      {isExporting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Book className="w-4 h-4" />}
                      <span className="hidden sm:inline">{isExporting ? '...' : 'EPUB'}</span>
                    </button>
                  </div>
                </>
              )}
              <button 
                onClick={() => setIsFocusMode(!isFocusMode)}
                className={`flex items-center gap-2 px-3 py-1.5 text-sm font-medium rounded-lg transition-colors ${isFocusMode ? 'bg-accent/20 text-accent hover:bg-accent/30' : 'text-text-main bg-surface-hover hover:bg-border'}`}
              >
                {isFocusMode ? <Minimize className="w-4 h-4" /> : <Maximize className="w-4 h-4" />} 
                <span className="hidden sm:inline">{isFocusMode ? 'Tutup Fokus' : 'Fokus'}</span>
              </button>
            </div>
          </div>

          <div className={`p-8 md:p-12 flex-1 relative ${isFocusMode ? 'overflow-y-auto custom-scrollbar' : 'overflow-hidden'}`}>
            {/* Decorative subtle gradient */}
            <div className="absolute top-0 left-0 right-0 h-32 bg-gradient-to-b from-accent/5 to-transparent pointer-events-none" />
            
            <div className={`relative z-10 h-full ${isFocusMode ? 'max-w-4xl mx-auto' : ''}`}>
              {!blogContent && !isLoading ? (
                <div className="h-full flex flex-col items-center justify-center text-text-muted space-y-6 py-20">
                  <div className="w-20 h-20 rounded-full bg-surface-hover flex items-center justify-center border border-border shadow-sm transition-colors duration-500">
                    <BookOpen className="w-8 h-8 text-text-muted" />
                  </div>
                  <div className="text-center space-y-2">
                    <h3 className="font-serif text-2xl text-text-main">Belum ada penjelasan</h3>
                    <p className="max-w-xs text-text-muted">
                      Hasil penjelasan akan muncul di sini dalam format artikel blog yang rapi dan mudah dibaca.
                    </p>
                  </div>
                </div>
              ) : (
                <div 
                  id="pdf-content" 
                  className={`markdown-body animate-in fade-in duration-700 p-4 transition-all duration-300`}
                  style={{
                    fontSize: {
                      1: '0.875rem',
                      2: '1rem',
                      3: '1.125rem',
                      4: '1.25rem',
                      5: '1.5rem'
                    }[fontSize as 1|2|3|4|5] || '1.125rem',
                    fontFamily: fontFamily === 'merriweather' ? '"Merriweather", serif' : 
                                fontFamily === 'crimson' ? '"Crimson Pro", serif' : 
                                undefined,
                    '--font-serif': fontFamily === 'merriweather' ? '"Merriweather", serif' : 
                                    fontFamily === 'crimson' ? '"Crimson Pro", serif' : 
                                    undefined,
                  } as React.CSSProperties}
                >
                  <Markdown
                    components={{
                      code: ({ className, children, ...props }: any) => {
                        const text = String(children);
                        const termMatch = text.match(/^\[(.*?)\]\(#term-(.*?)\)$/);
                        if (termMatch) {
                          const termWord = termMatch[1];
                          const termId = termMatch[2];
                          const isClicked = clickedTerms.has(termId);
                          return (
                            <button
                              onClick={(e) => {
                                e.preventDefault();
                                handleTermClick(termId, termWord);
                              }}
                              className={`${isClicked ? 'text-purple-400 border-purple-400/50 hover:bg-purple-500/10' : 'text-accent border-accent/50 hover:bg-accent/10'} border-b border-dashed transition-colors cursor-help font-medium px-0.5 rounded`}
                              title="Klik untuk penjelasan"
                            >
                              {termWord}
                            </button>
                          );
                        }
                        return <code className={className} {...props}>{children}</code>;
                      },
                      a: ({ node, href, children, ...props }) => {
                        if (href?.startsWith('#term-')) {
                          const termId = href.replace('#term-', '');
                          const isClicked = clickedTerms.has(termId);
                          return (
                            <button
                              onClick={(e) => {
                                e.preventDefault();
                                handleTermClick(termId, String(children));
                              }}
                              className={`${isClicked ? 'text-purple-400 border-purple-400/50 hover:bg-purple-500/10' : 'text-accent border-accent/50 hover:bg-accent/10'} border-b border-dashed transition-colors cursor-help font-medium px-0.5 rounded`}
                              title="Klik untuk penjelasan"
                            >
                              {children}
                            </button>
                          );
                        }
                        return <a href={href} target="_blank" rel="noopener noreferrer" className="text-accent underline underline-offset-4 decoration-accent/30 hover:decoration-accent transition-colors" {...props}>{children}</a>;
                      }
                    }}
                  >
                    {blogContent}
                  </Markdown>
                </div>
              )}
            </div>
          </div>
        </div>
      </main>

      {/* Term Modal */}
      {activeTermId && glossary[activeTermId] && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-surface border border-border rounded-3xl w-full max-w-lg overflow-hidden shadow-2xl relative flex flex-col max-h-[90vh] transition-colors duration-500">
            <button 
              onClick={() => setActiveTermId(null)}
              className="absolute top-4 right-4 p-2 bg-surface-hover/50 hover:bg-border text-text-muted hover:text-text-main rounded-full transition-colors z-10"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="overflow-y-auto custom-scrollbar flex-1">
              {glossary[activeTermId].imageUrl ? (
                <div className="w-full h-48 sm:h-64 bg-surface-hover relative transition-colors duration-500">
                  <img 
                    src={glossary[activeTermId].imageUrl} 
                    alt={glossary[activeTermId].word} 
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-surface to-transparent transition-colors duration-500" />
                </div>
              ) : glossary[activeTermId].explanation ? (
                <div className="p-6 sm:p-8 pb-0 flex justify-between items-start sm:items-center flex-col sm:flex-row gap-4">
                  <h3 className="font-serif text-3xl font-medium text-text-main capitalize">
                    {glossary[activeTermId].word}
                  </h3>
                  <button
                    onClick={() => generateImage(activeTermId, glossary[activeTermId].word)}
                    disabled={glossary[activeTermId].isImageLoading}
                    className="px-3 py-1.5 bg-surface-hover hover:bg-border text-text-main text-sm rounded-lg flex items-center gap-2 transition-colors disabled:opacity-50 shrink-0"
                  >
                    {glossary[activeTermId].isImageLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                    Buat Gambar
                  </button>
                </div>
              ) : null}

              <div className="p-6 sm:p-8 pt-4">
                {glossary[activeTermId].imageUrl && (
                  <h3 className="font-serif text-3xl font-medium text-text-main mb-4 capitalize">
                    {glossary[activeTermId].word}
                  </h3>
                )}
                
                {!glossary[activeTermId].explanation && !glossary[activeTermId].isInitialLoading ? (
                  <div className="flex flex-col items-center justify-center py-8 space-y-6">
                    <div className="text-center space-y-2">
                      <h3 className="font-serif text-2xl text-text-main">Penjelasan Kata</h3>
                      <p className="text-text-muted text-sm">Pilih format penjelasan untuk kata <strong className="text-text-main">{glossary[activeTermId].word}</strong></p>
                    </div>

                    {/* Initial Generate Options */}
                    <div className="w-full max-w-sm space-y-3 bg-surface-hover/50 p-4 rounded-2xl border border-border/50 transition-colors duration-500">
                      <div className="space-y-1.5">
                        <label className="text-[10px] font-medium text-text-muted uppercase tracking-wider">Model AI</label>
                        <select 
                          value={regenModel} 
                          onChange={e => setRegenModel(e.target.value)} 
                          className="w-full bg-surface border border-border rounded-lg p-2.5 text-sm text-text-main focus:border-accent outline-none transition-colors duration-500"
                        >
                          <option value="gemini-3-flash-preview">Gemini 3 Flash</option>
                          <option value="gemini-3.1-pro-preview">Gemini 3.1 Pro</option>
                          <option value="gemini-3-pro-preview">Gemini 3 Pro</option>
                          <option value="gemini-2.5-flash-preview">Gemini 2.5 Flash</option>
                        </select>
                      </div>
                      <div className="space-y-1.5">
                        <label className="text-[10px] font-medium text-text-muted uppercase tracking-wider">Gaya Bahasa</label>
                        <select 
                          value={regenTone} 
                          onChange={e => setRegenTone(e.target.value)} 
                          className="w-full bg-surface border border-border rounded-lg p-2.5 text-sm text-text-main focus:border-accent outline-none transition-colors duration-500"
                        >
                          <option value="edukasi">Edukasi Awam</option>
                          <option value="fun">Fun & Santai</option>
                          <option value="sokratik">Sokratik</option>
                          <option value="storytelling">Bercerita</option>
                        </select>
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row gap-3 w-full max-w-sm">
                      <button
                        onClick={() => loadExplanation(activeTermId, glossary[activeTermId].word, false)}
                        className="flex-1 py-3 px-4 bg-surface-hover hover:bg-border text-text-main rounded-xl font-medium flex items-center justify-center gap-2 transition-colors"
                      >
                        <AlignLeft className="w-4 h-4" /> Teks Saja
                      </button>
                      <button
                        onClick={() => loadExplanation(activeTermId, glossary[activeTermId].word, true)}
                        className="flex-1 py-3 px-4 bg-accent hover:bg-accent-hover text-white rounded-xl font-medium flex items-center justify-center gap-2 transition-colors"
                      >
                        <Sparkles className="w-4 h-4" /> Teks + Gambar
                      </button>
                    </div>
                  </div>
                ) : glossary[activeTermId].isInitialLoading ? (
                  <div className="flex items-center gap-3 text-text-muted py-4">
                    <Loader2 className="w-5 h-5 animate-spin" />
                    <span>Memuat penjelasan{glossary[activeTermId].isImageLoading ? ' & gambar' : ''}...</span>
                  </div>
                ) : glossary[activeTermId].isRegenerating ? (
                  <div className="flex items-center gap-3 text-text-muted py-4">
                    <Loader2 className="w-5 h-5 animate-spin" />
                    <span>Menulis ulang penjelasan...</span>
                  </div>
                ) : (
                  <>
                    <div className="prose prose-invert prose-orange max-w-none text-text-main leading-relaxed mb-8">
                      <Markdown>{glossary[activeTermId].explanation}</Markdown>
                    </div>

                    {/* Regenerate Options */}
                    <div className="mt-6 pt-6 border-t border-border space-y-4 transition-colors duration-500">
                      <p className="text-sm font-medium text-text-muted">Kurang paham? Coba jelaskan ulang:</p>
                      <div className="grid grid-cols-2 gap-3">
                        <select 
                          value={regenModel} 
                          onChange={e => setRegenModel(e.target.value)} 
                          className="bg-surface-hover border border-border rounded-lg p-2 text-xs text-text-main focus:border-accent outline-none transition-colors duration-500"
                        >
                          <option value="gemini-3-flash-preview">Gemini 3 Flash</option>
                          <option value="gemini-3.1-pro-preview">Gemini 3.1 Pro</option>
                          <option value="gemini-3-pro-preview">Gemini 3 Pro</option>
                          <option value="gemini-2.5-flash-preview">Gemini 2.5 Flash</option>
                        </select>
                        <select 
                          value={regenTone} 
                          onChange={e => setRegenTone(e.target.value)} 
                          className="bg-surface-hover border border-border rounded-lg p-2 text-xs text-text-main focus:border-accent outline-none transition-colors duration-500"
                        >
                          <option value="edukasi">Edukasi Awam</option>
                          <option value="fun">Fun & Santai</option>
                          <option value="sokratik">Sokratik</option>
                          <option value="storytelling">Bercerita</option>
                        </select>
                      </div>
                      <button
                        onClick={() => regenerateExplanation(activeTermId, glossary[activeTermId].word)}
                        disabled={glossary[activeTermId].isRegenerating || glossary[activeTermId].isInitialLoading}
                        className="w-full py-2 bg-surface-hover hover:bg-border text-text-main text-sm font-medium rounded-lg flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
                      >
                        <RefreshCw className="w-4 h-4" /> Tulis Ulang Penjelasan
                      </button>
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
