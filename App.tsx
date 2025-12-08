
import React, { useState, useCallback, useRef, useMemo, useEffect } from 'react';
import { generateWireframeCode, detectInteractiveElements } from './services/geminiService';
import { AppState, GeneratedResponse, ScreenData, Hotspot } from './types';
import { PreviewFrame } from './components/PreviewFrame';
import { CodeEditor } from './components/CodeEditor';
import { Button } from './components/Button';

// Placeholder initial code
const INITIAL_CODE_PLACEHOLDER = `
// Upload screens to generate a multi-step user journey.
// The AI will wire them together interactively.
`;

type WizardStep = 1 | 2 | 3;

const App: React.FC = () => {
  const [currentStep, setCurrentStep] = useState<WizardStep>(1);
  const [appState, setAppState] = useState<AppState>(AppState.IDLE);
  const [screens, setScreens] = useState<ScreenData[]>([]);
  const [userPrompt, setUserPrompt] = useState<string>("");
  const [generatedCode, setGeneratedCode] = useState<string>(INITIAL_CODE_PLACEHOLDER);
  const [explanation, setExplanation] = useState<string>("");
  const [activeTab, setActiveTab] = useState<'preview' | 'code'>('preview');
  
  // Interaction Editor State
  const [editingScreenId, setEditingScreenId] = useState<string | null>(null);
  const [configuringHotspotId, setConfiguringHotspotId] = useState<string | null>(null);
  const [isScanning, setIsScanning] = useState(false);
  
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [dragActive, setDragActive] = useState(false);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      processFiles(Array.from(e.target.files));
    }
  };

  const processFiles = (files: File[]) => {
    const imageFiles = files.filter(file => file.type.startsWith('image/'));
    
    if (imageFiles.length === 0) {
      alert("Please upload valid image files.");
      return;
    }

    let loadedCount = 0;
    const newScreens: ScreenData[] = [];

    imageFiles.forEach(file => {
      const reader = new FileReader();
      reader.onload = (event) => {
        const src = event.target?.result as string;
        
        const img = new Image();
        img.onload = () => {
          newScreens.push({
            id: Math.random().toString(36).substr(2, 9),
            file,
            src,
            width: img.naturalWidth,
            height: img.naturalHeight,
            type: file.type,
            name: `Screen ${screens.length + newScreens.length + 1}`, // Default name
            hotspots: []
          });
          
          loadedCount++;
          if (loadedCount === imageFiles.length) {
            setScreens(prev => [...prev, ...newScreens]);
            setAppState(AppState.IDLE);
            setCurrentStep(2);
          }
        };
        img.src = src;
      };
      reader.readAsDataURL(file);
    });
  };

  const updateScreenName = (id: string, name: string) => {
    setScreens(prev => prev.map(s => s.id === id ? { ...s, name } : s));
  };

  const removeScreen = (id: string) => {
    setScreens(prev => {
        const remaining = prev.filter(s => s.id !== id);
        if (remaining.length === 0) setCurrentStep(1);
        return remaining;
    });
  };

  // Run AI Scan for a specific screen
  const scanScreenForHotspots = async (screenId: string) => {
    const screen = screens.find(s => s.id === screenId);
    if (!screen) return;

    setIsScanning(true);
    try {
        const detectedHotspots = await detectInteractiveElements(screen);
        setScreens(prev => prev.map(s => {
           if (s.id === screenId) {
             // Append new hotspots, avoid duplicates if logic allows (here we just add)
             return { ...s, hotspots: [...s.hotspots, ...detectedHotspots] };
           }
           return s;
        }));
    } catch (e) {
        console.error("Scan failed", e);
    } finally {
        setIsScanning(false);
    }
  };

  const updateHotspotTarget = (screenId: string, hotspotId: string, targetId: string) => {
    setScreens(prev => prev.map(s => {
      if (s.id === screenId) {
        return {
             ...s,
             hotspots: s.hotspots.map(h => h.id === hotspotId ? { ...h, targetScreenId: targetId } : h)
        };
      }
      return s;
    }));
  };

  const removeHotspot = (screenId: string, hotspotId: string) => {
    setScreens(prev => prev.map(s => {
      if (s.id === screenId) {
        return { ...s, hotspots: s.hotspots.filter(h => h.id !== hotspotId) };
      }
      return s;
    }));
  };


  const handleGenerate = async () => {
    if (screens.length === 0) return;

    setAppState(AppState.GENERATING);
    try {
      const response: GeneratedResponse = await generateWireframeCode(screens, userPrompt);
      setGeneratedCode(response.code);
      if (response.explanation) setExplanation(response.explanation);
      
      setAppState(AppState.COMPLETE);
      setCurrentStep(3);
      setActiveTab('preview');
    } catch (error) {
      console.error(error);
      setAppState(AppState.ERROR);
      alert("Failed to generate code. Please check your API key and try again.");
    }
  };

  const handleReset = () => {
    setScreens([]);
    setGeneratedCode(INITIAL_CODE_PLACEHOLDER);
    setAppState(AppState.IDLE);
    setUserPrompt("");
    setExplanation("");
    setCurrentStep(1);
    setEditingScreenId(null);
    setConfiguringHotspotId(null);
  };

  // Inject the actual image URLs into the generated code
  const codeToRender = useMemo(() => {
    if (screens.length === 0) return generatedCode;
    
    let processedCode = generatedCode;
    screens.forEach((screen, index) => {
      // Replace generic placeholders with actual data URIs
      const placeholder = `PLACEHOLDER_IMG_${index}`;
      // Use a global regex to replace all instances
      processedCode = processedCode.split(placeholder).join(screen.src);
    });
    return processedCode;
  }, [generatedCode, screens]);

  // Drag and Drop handlers
  const handleDrag = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      processFiles(Array.from(e.dataTransfer.files));
    }
  }, []);

  // --- Render Editor ---
  const activeScreenForEditing = useMemo(() => 
    screens.find(s => s.id === editingScreenId), 
  [screens, editingScreenId]);

  // Auto-scan on editor open if no hotspots exist
  useEffect(() => {
      if (activeScreenForEditing && activeScreenForEditing.hotspots.length === 0 && !isScanning) {
        scanScreenForHotspots(activeScreenForEditing.id);
      }
  }, [editingScreenId]); 

  return (
    <div className="min-h-screen bg-[#0f172a] text-slate-200 flex flex-col h-screen overflow-hidden font-sans">
      
      {/* Header */}
      <header className="h-16 border-b border-slate-800 flex items-center justify-between px-6 bg-[#1e293b] shrink-0 z-10 shadow-lg">
        <div className="flex items-center gap-2 cursor-pointer group" onClick={() => setCurrentStep(1)}>
          <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center shadow-lg shadow-indigo-500/20 group-hover:shadow-indigo-500/40 transition-all">
            <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 5a1 1 0 011-1h14a1 1 0 011 1v2a1 1 0 01-1 1H5a1 1 0 01-1-1V5zM4 13a1 1 0 011-1h6a1 1 0 011 1v6a1 1 0 01-1 1H5a1 1 0 01-1-1v-6zM16 13a1 1 0 011-1h2a1 1 0 011 1v6a1 1 0 01-1 1h-2a1 1 0 01-1-1v-6z"></path></svg>
          </div>
          <h1 className="text-xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-indigo-400 to-purple-400">
            Gemini UI Journey
          </h1>
        </div>
        
        {/* Wizard Steps Indicator */}
        <div className="hidden md:flex items-center bg-slate-900/50 rounded-full p-1 border border-slate-800">
            {([1, 2, 3] as WizardStep[]).map((step) => (
              <div key={step} className="flex items-center">
                <div 
                  className={`
                    px-4 py-1.5 rounded-full text-sm font-medium transition-all flex items-center gap-2
                    ${currentStep === step ? 'bg-indigo-600 text-white shadow-md' : 
                      currentStep > step ? 'text-indigo-400' : 'text-slate-500'}
                  `}
                >
                  <span className={`w-5 h-5 flex items-center justify-center rounded-full text-[10px] border ${currentStep === step ? 'border-white/30' : 'border-current'}`}>
                    {currentStep > step ? '✓' : step}
                  </span>
                  {step === 1 && 'Upload'}
                  {step === 2 && 'Map Journey'}
                  {step === 3 && 'Result'}
                </div>
                {step < 3 && <div className="w-4 h-[1px] bg-slate-700 mx-1"></div>}
              </div>
            ))}
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 overflow-hidden relative">
        
        {/* Step 1: Upload */}
        {currentStep === 1 && (
          <div className="absolute inset-0 flex flex-col items-center justify-center p-6 animate-fade-in bg-gradient-to-b from-[#0f172a] to-[#1e293b]">
            <div className="max-w-2xl w-full space-y-8 text-center relative z-10">
              <div className="space-y-3">
                <h2 className="text-4xl font-extrabold text-white tracking-tight">Generate Interactive User Journeys</h2>
                <p className="text-lg text-slate-400 max-w-lg mx-auto">
                  Upload multiple screenshots. Gemini will wire them together into a clickable prototype.
                </p>
              </div>

              <div 
                className={`
                  relative h-96 border-2 border-dashed rounded-3xl flex flex-col items-center justify-center transition-all cursor-pointer overflow-hidden group
                  ${dragActive ? 'border-indigo-500 bg-indigo-500/10 scale-[1.02]' : 'border-slate-700 bg-slate-800/40 hover:border-slate-500 hover:bg-slate-800/60'}
                `}
                onDragEnter={handleDrag}
                onDragLeave={handleDrag}
                onDragOver={handleDrag}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current?.click()}
              >
                <div className="p-8 flex flex-col items-center gap-6 transition-transform group-hover:scale-105 duration-300">
                  <div className="w-20 h-20 rounded-2xl bg-slate-800 shadow-xl border border-slate-700 flex items-center justify-center group-hover:shadow-indigo-500/20 group-hover:border-indigo-500/50 transition-all">
                    <svg className="w-10 h-10 text-indigo-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10"></path></svg>
                  </div>
                  <div>
                    <p className="text-xl font-semibold text-white">Drop multiple screens here</p>
                    <p className="text-slate-500 mt-2">or click to browse</p>
                  </div>
                </div>
                <input 
                  ref={fileInputRef}
                  type="file" 
                  accept="image/*" 
                  multiple
                  className="hidden" 
                  onChange={handleFileChange} 
                />
              </div>
            </div>
          </div>
        )}

        {/* Step 2: Configure Journey */}
        {currentStep === 2 && screens.length > 0 && (
          <div className="absolute inset-0 overflow-y-auto bg-[#0f172a] animate-fade-in custom-scrollbar">
             <div className="min-h-full flex flex-col items-center p-4 sm:p-8 gap-8">
                
                <div className="w-full max-w-7xl space-y-2">
                  <h2 className="text-2xl font-bold text-white">Design User Journey</h2>
                  <p className="text-slate-400">Map automatically detected hotspots to other screens.</p>
                </div>

                {/* Storyboard Strip */}
                <div className="w-full max-w-7xl grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                  {screens.map((screen, idx) => (
                    <div key={screen.id} className="bg-slate-800/50 rounded-xl border border-slate-700 p-3 group hover:border-indigo-500/50 transition-all flex flex-col gap-3 relative">
                       <div className="relative aspect-[9/16] bg-black rounded-lg overflow-hidden border border-slate-800">
                          <img 
                            src={screen.src} 
                            alt={screen.name} 
                            className="w-full h-full object-contain opacity-80 group-hover:opacity-100 transition-opacity"
                          />
                          
                          {/* Interaction Counter Badge */}
                          {screen.hotspots.length > 0 && (
                             <div className="absolute bottom-2 left-2 bg-indigo-600 text-white text-[10px] px-2 py-0.5 rounded-full font-bold shadow-sm z-10">
                               {screen.hotspots.length} Zones
                             </div>
                          )}
                          
                          {screen.hotspots.filter(h => h.targetScreenId).length > 0 && (
                             <div className="absolute bottom-2 right-2 bg-green-500 text-white text-[10px] px-2 py-0.5 rounded-full font-bold shadow-sm z-10">
                               {screen.hotspots.filter(h => h.targetScreenId).length} Linked
                             </div>
                          )}

                          <button 
                            onClick={() => setEditingScreenId(screen.id)}
                            className="absolute inset-0 flex items-center justify-center bg-black/40 opacity-0 group-hover:opacity-100 transition-all z-20 cursor-pointer"
                          >
                             <div className="bg-indigo-600 text-white px-3 py-1.5 rounded-lg text-sm font-medium shadow-lg transform translate-y-2 group-hover:translate-y-0 transition-transform">
                                Map Interactions
                             </div>
                          </button>

                          <button 
                            onClick={(e) => { e.stopPropagation(); removeScreen(screen.id); }}
                            className="absolute top-2 right-2 p-1.5 bg-red-500/90 text-white rounded-md opacity-0 group-hover:opacity-100 transition-opacity hover:bg-red-600 z-30"
                            title="Remove Screen"
                          >
                            <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" /></svg>
                          </button>
                       </div>
                       <div>
                         <label className="block text-xs font-medium text-slate-500 mb-1">Screen Name</label>
                         <input 
                           type="text" 
                           value={screen.name}
                           onChange={(e) => updateScreenName(screen.id, e.target.value)}
                           className="w-full bg-slate-900 border border-slate-700 rounded px-3 py-2 text-sm text-white focus:outline-none focus:border-indigo-500 transition-colors"
                           placeholder="e.g. Home Page"
                         />
                       </div>
                    </div>
                  ))}
                  
                  {/* Add More Button */}
                  <div 
                    onClick={() => fileInputRef.current?.click()}
                    className="aspect-[9/16] rounded-xl border-2 border-dashed border-slate-700 hover:border-indigo-500/50 hover:bg-slate-800/30 flex flex-col items-center justify-center cursor-pointer transition-all gap-2 group text-slate-500 hover:text-indigo-400"
                  >
                     <div className="w-10 h-10 rounded-full bg-slate-800 flex items-center justify-center group-hover:scale-110 transition-transform">
                        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 4v16m8-8H4" /></svg>
                     </div>
                     <span className="text-sm font-medium">Add Screen</span>
                  </div>
                </div>

                {/* Configuration Panel */}
                <div className="w-full max-w-7xl bg-slate-800/30 p-6 rounded-2xl border border-slate-700/50 grid grid-cols-1 lg:grid-cols-3 gap-8">
                    <div className="lg:col-span-2 space-y-4">
                      <label className="block text-base font-medium text-white">
                        Additional Instructions (Optional)
                      </label>
                      <textarea 
                          value={userPrompt}
                          onChange={(e) => setUserPrompt(e.target.value)}
                          placeholder="Describe any other logic (e.g., 'The back arrow always goes to the previous screen', 'Double clicking the logo resets the app')."
                          className="w-full h-32 bg-slate-900 border border-slate-700 rounded-xl p-4 text-slate-200 placeholder-slate-600 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500 resize-none transition-all"
                      />
                    </div>
                    <div className="flex flex-col justify-end">
                       <Button 
                         onClick={handleGenerate}
                         isLoading={appState === AppState.GENERATING}
                         className="w-full py-4 text-lg shadow-xl shadow-indigo-900/20"
                       >
                         {appState === AppState.GENERATING ? 'Wiring Prototype...' : 'Generate Journey'}
                       </Button>
                       <p className="text-center text-xs text-slate-500 mt-3">
                         Combines mapped hotspots & AI inference
                       </p>
                    </div>
                </div>

             </div>
          </div>
        )}

        {/* Interaction Editor Modal (Mapping Mode) */}
        {editingScreenId && activeScreenForEditing && (
          <div className="absolute inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in">
             <div className="bg-[#1e293b] w-full max-w-6xl h-[90vh] rounded-2xl border border-slate-700 flex flex-col overflow-hidden shadow-2xl">
                
                {/* Editor Header */}
                <div className="h-14 border-b border-slate-700 flex items-center justify-between px-6 bg-[#0f172a]">
                   <div className="flex items-center gap-4">
                     <h3 className="text-lg font-bold text-white">Map Interactions: <span className="text-indigo-400">{activeScreenForEditing.name}</span></h3>
                     {isScanning && <span className="text-xs text-yellow-400 animate-pulse">Scanning UI for buttons...</span>}
                     {!isScanning && activeScreenForEditing.hotspots.length > 0 && (
                        <span className="text-xs text-slate-400">{activeScreenForEditing.hotspots.length} interactive zones found</span>
                     )}
                   </div>
                   <div className="flex items-center gap-2">
                       <Button 
                        variant="secondary" 
                        className="py-1 px-3 text-xs h-8" 
                        onClick={() => scanScreenForHotspots(activeScreenForEditing.id)}
                        isLoading={isScanning}
                       >
                         Re-scan UI
                       </Button>
                       <button 
                         onClick={() => { setEditingScreenId(null); setConfiguringHotspotId(null); }}
                         className="text-slate-400 hover:text-white transition-colors ml-4"
                       >
                         <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" /></svg>
                       </button>
                   </div>
                </div>

                {/* Editor Canvas */}
                <div className="flex-1 overflow-hidden relative bg-slate-900 flex items-center justify-center p-8 select-none">
                    <div className="relative shadow-2xl inline-block" style={{ maxHeight: '100%', maxWidth: '100%' }}>
                       <img 
                         src={activeScreenForEditing.src} 
                         className="max-h-[calc(90vh-8rem)] object-contain block pointer-events-none select-none opacity-80"
                         alt="Editor Target"
                       />
                       
                       {/* Interactive Overlay Layer */}
                       <div className="absolute inset-0">
                         {/* Existing Hotspots */}
                         {activeScreenForEditing.hotspots.map((h, i) => {
                            const isConfiguring = h.id === configuringHotspotId;
                            const isMapped = !!h.targetScreenId;
                            const targetName = screens.find(s => s.id === h.targetScreenId)?.name || "Select Target";
                            
                            // Determine position for popover (flip if near bottom)
                            const isNearBottom = h.y > 60;

                            return (
                              <div 
                                key={h.id}
                                className={`
                                    absolute transition-all cursor-pointer group animate-pop-in
                                    ${isConfiguring ? 'z-50 ring-2 ring-white shadow-[0_0_0_2px_rgba(0,0,0,1)]' : 'z-10 hover:z-20'}
                                `}
                                style={{ 
                                  top: `${h.y}%`, 
                                  left: `${h.x}%`, 
                                  width: `${h.width}%`, 
                                  height: `${h.height}%`,
                                  animationDelay: `${i * 50}ms`
                                }}
                                onMouseDown={(e) => e.stopPropagation()} 
                                onClick={(e) => { e.stopPropagation(); setConfiguringHotspotId(h.id); }}
                              >
                                 {/* Visual Representation of the Hotspot */}
                                 <div className={`
                                     w-full h-full border-2 
                                     ${isMapped 
                                        ? 'border-indigo-400 bg-indigo-500/20 shadow-[0_0_5px_rgba(99,102,241,0.5)]' 
                                        : 'border-yellow-400 border-dashed bg-yellow-400/10 hover:bg-yellow-400/20 shadow-[0_0_2px_rgba(0,0,0,0.8)]'}
                                 `}></div>

                                 {/* Tooltip / Label */}
                                 {!isConfiguring && (
                                   <div className={`
                                       absolute left-0 -top-6 whitespace-nowrap text-[10px] font-bold px-2 py-0.5 rounded shadow-sm flex items-center gap-1
                                       ${isMapped ? 'bg-indigo-600 text-white' : 'bg-yellow-500 text-black'}
                                       opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none
                                   `}>
                                      <span>{h.label || 'Zone'}</span>
                                      {isMapped && <span className="opacity-75">→ {targetName}</span>}
                                   </div>
                                 )}

                                 {/* Configuration Popover */}
                                 {isConfiguring && (
                                   <div 
                                     className={`absolute ${isNearBottom ? 'bottom-full mb-2' : 'top-full mt-2'} left-0 min-w-[200px] bg-slate-800 border border-slate-600 rounded-lg shadow-2xl p-3 flex flex-col gap-2 z-50 animate-fade-in`}
                                     onMouseDown={(e) => e.stopPropagation()}
                                     onClick={(e) => e.stopPropagation()}
                                   >
                                      <div className="flex justify-between items-center border-b border-slate-700 pb-2 mb-1">
                                         <span className="text-xs font-bold text-white truncate max-w-[120px]">{h.label || 'Interaction'}</span>
                                         <button onClick={() => removeHotspot(activeScreenForEditing.id, h.id)} className="text-red-400 hover:text-red-300 text-xs">Delete</button>
                                      </div>
                                      
                                      <div className="space-y-1">
                                        <label className="text-[10px] text-slate-400 uppercase font-semibold">Navigate To</label>
                                        <select 
                                            autoFocus
                                            value={h.targetScreenId}
                                            onChange={(e) => updateHotspotTarget(activeScreenForEditing.id, h.id, e.target.value)}
                                            className="w-full bg-slate-900 border border-slate-700 rounded px-2 py-1.5 text-xs text-white focus:outline-none focus:border-indigo-500"
                                          >
                                            <option value="" disabled>Select Screen...</option>
                                            {screens.filter(s => s.id !== activeScreenForEditing.id).map(s => (
                                              <option key={s.id} value={s.id}>{s.name}</option>
                                            ))}
                                          </select>
                                      </div>

                                      <div className="pt-2">
                                         <button 
                                           onClick={(e) => { e.stopPropagation(); setConfiguringHotspotId(null); }}
                                           className="w-full bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium py-1.5 rounded transition-colors"
                                         >
                                           Done
                                         </button>
                                      </div>
                                   </div>
                                 )}
                              </div>
                            );
                         })}
                       </div>
                    </div>
                </div>

                {/* Footer Instructions */}
                <div className="h-10 bg-[#0f172a] border-t border-slate-800 flex items-center justify-center text-xs text-slate-500 gap-4">
                   <div className="flex items-center gap-1">
                      <div className="w-3 h-3 border-2 border-yellow-400 border-dashed bg-yellow-400/10"></div>
                      <span>Unmapped Zone</span>
                   </div>
                   <div className="flex items-center gap-1">
                      <div className="w-3 h-3 border-2 border-indigo-400 bg-indigo-500/20"></div>
                      <span>Mapped Connection</span>
                   </div>
                </div>

             </div>
          </div>
        )}

        {/* Step 3: Result */}
        {currentStep === 3 && (
           <div className="absolute inset-0 flex flex-col animate-fade-in bg-[#0f172a]">
              {/* Toolbar */}
              <div className="h-16 border-b border-slate-800 bg-[#1e293b] px-6 flex items-center justify-between shrink-0 shadow-md z-20">
                  <div className="flex items-center gap-6">
                    <h2 className="text-white font-semibold hidden md:block">Interactive Preview</h2>
                    <div className="flex items-center gap-1 bg-slate-800 p-1 rounded-lg border border-slate-700">
                      <button
                        onClick={() => setActiveTab('preview')}
                        className={`px-5 py-2 rounded-md text-sm font-medium transition-all ${activeTab === 'preview' ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-400 hover:text-white'}`}
                      >
                        Preview
                      </button>
                      <button
                        onClick={() => setActiveTab('code')}
                        className={`px-5 py-2 rounded-md text-sm font-medium transition-all ${activeTab === 'code' ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-400 hover:text-white'}`}
                      >
                        Source Code
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center gap-4">
                     <div className="hidden lg:flex flex-col items-end mr-2">
                       <span className="text-xs font-medium text-slate-300">Generated Prototype</span>
                       <span className="text-[10px] text-slate-500">{screens.length} Linked Screens</span>
                     </div>
                     <div className="h-8 w-[1px] bg-slate-700 hidden lg:block"></div>
                     <Button variant="secondary" onClick={handleReset} className="py-2 text-sm border-slate-600">
                        New Project
                     </Button>
                  </div>
              </div>

              {/* Viewer Area */}
              <div className="flex-1 overflow-hidden flex relative bg-[#0f172a]">
                 
                 {/* Main Canvas */}
                 <div className="flex-1 flex flex-col relative overflow-hidden">
                    
                    {/* Rendered Preview */}
                    <div className={`flex-1 flex flex-col ${activeTab === 'preview' ? 'flex' : 'hidden'} bg-slate-900/50 p-4 md:p-8 overflow-hidden`}>
                      <div className="max-w-[400px] w-full mx-auto bg-white rounded-[2.5rem] shadow-2xl overflow-hidden border-[8px] border-slate-800 flex flex-col h-full relative">
                         {/* Phone Notch */}
                         <div className="absolute top-0 left-1/2 -translate-x-1/2 w-32 h-6 bg-slate-800 rounded-b-xl z-20"></div>

                         {/* Iframe Content */}
                         <div className="flex-1 relative bg-white overflow-hidden rounded-[2rem]">
                           <PreviewFrame code={codeToRender} className="w-full h-full" />
                         </div>
                         
                         {/* Home Indicator */}
                         <div className="absolute bottom-1 left-1/2 -translate-x-1/2 w-1/3 h-1 bg-slate-800/20 rounded-full pointer-events-none"></div>
                      </div>
                    </div>

                    {/* Code Editor */}
                    <div className={`absolute inset-0 ${activeTab === 'code' ? 'block' : 'hidden'} bg-[#0f172a]`}>
                      <CodeEditor code={generatedCode} />
                    </div>
                 </div>

                 {/* Sidebar */}
                 {explanation && (
                   <div className="w-96 shrink-0 border-l border-slate-800 bg-[#1e293b] flex flex-col hidden 2xl:flex shadow-xl z-10">
                      <div className="p-6 border-b border-slate-800">
                        <h3 className="font-bold text-white flex items-center gap-2">
                          <svg className="w-5 h-5 text-indigo-400" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                          Journey Details
                        </h3>
                      </div>
                      <div className="p-6 overflow-y-auto flex-1 custom-scrollbar">
                        <div className="prose prose-invert prose-sm max-w-none">
                          <p className="text-slate-300 leading-relaxed whitespace-pre-wrap">
                            {explanation}
                          </p>
                        </div>
                      </div>
                      
                      <div className="p-6 bg-slate-900 border-t border-slate-800">
                          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-3">Screen Flow</p>
                          <div className="grid grid-cols-3 gap-2">
                            {screens.map((s, i) => (
                              <div key={s.id} className="aspect-[9/16] rounded border border-slate-700 overflow-hidden bg-black relative group cursor-help">
                                <img src={s.src} className="w-full h-full object-cover opacity-60" />
                                <div className="absolute inset-0 flex items-center justify-center text-[10px] font-bold text-white bg-black/40">
                                  {i + 1}
                                </div>
                                <div className="absolute bottom-0 inset-x-0 bg-black/80 text-[8px] text-white p-1 truncate">
                                  {s.name}
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                   </div>
                 )}
              </div>
           </div>
        )}

      </main>
    </div>
  );
};

export default App;
