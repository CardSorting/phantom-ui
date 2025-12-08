
import { GoogleGenAI, Type } from "@google/genai";
import { GeneratedResponse, ScreenData, Hotspot } from '../types';

const getClient = () => {
  const apiKey = process.env.API_KEY;
  if (!apiKey) {
    throw new Error("API Key not found in environment variables");
  }
  return new GoogleGenAI({ apiKey });
};

// New function to detect interactive elements using Gemini Vision
export const detectInteractiveElements = async (
  screen: ScreenData
): Promise<Hotspot[]> => {
  try {
    const ai = getClient();
    const modelId = "gemini-2.5-flash"; // Fast model for vision tasks

    const base64Data = screen.src.split(',')[1];

    const prompt = `
      Analyze this UI screenshot and identify all interactive elements (buttons, inputs, links, clickable icons).
      Return a list of bounding boxes for these elements.
      
      For each element, provide:
      - y_min, x_min, y_max, x_max (0-100 scale)
      - label (short description, e.g. "Login Button", "Back Arrow")
    `;

    const response = await ai.models.generateContent({
      model: modelId,
      contents: [
        { text: prompt },
        { inlineData: { mimeType: screen.type, data: base64Data } }
      ],
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              ymin: { type: Type.NUMBER },
              xmin: { type: Type.NUMBER },
              ymax: { type: Type.NUMBER },
              xmax: { type: Type.NUMBER },
              label: { type: Type.STRING }
            }
          }
        }
      }
    });

    const rawData = JSON.parse(response.text || "[]");

    // Convert to Hotspot format
    return rawData.map((item: any) => ({
      id: Math.random().toString(36).substr(2, 9),
      x: item.xmin,
      y: item.ymin,
      width: item.xmax - item.xmin,
      height: item.ymax - item.ymin,
      targetScreenId: "", // Initially unmapped
      label: item.label
    }));

  } catch (error) {
    console.error("Error detecting elements:", error);
    return [];
  }
};

export const generateWireframeCode = async (
  screens: ScreenData[], 
  promptDetails: string = ""
): Promise<GeneratedResponse> => {
  try {
    const ai = getClient();
    const modelId = "gemini-3-pro-preview";

    // Construct the parts array with interleaved text and images
    const contentsParts: any[] = [];
    
    // Intro text
    contentsParts.push({ 
      text: `Here are ${screens.length} UI screens that form a user journey. 
      I will provide the image, name, and explicitly mapped interaction zones (hotspots) for each screen. 
      Your goal is to wire them together into a single interactive prototype.` 
    });

    // Add each screen and its hotspots
    screens.forEach((screen, index) => {
       const base64Data = screen.src.split(',')[1];
       
       let hotspotDesc = "";
       if (screen.hotspots.length > 0) {
         hotspotDesc = "\nINTERACTION ZONES (Phantom States):";
         screen.hotspots.forEach((h, hIdx) => {
            // Find target screen name for clearer context
            const targetScreen = screens.find(s => s.id === h.targetScreenId);
            
            // Only include mapped hotspots in the prompt
            if (targetScreen) {
                const targetName = targetScreen.name;
                hotspotDesc += `\n  - Zone ${hIdx + 1} (${h.label || 'Interaction'}): Rect[top:${h.y}%, left:${h.x}%, w:${h.width}%, h:${h.height}%] -> NAVIGATE TO Screen "${targetName}" (ID: ${targetScreen.name.toUpperCase().replace(/\s+/g, '_')})`;
            }
         });
       }

       contentsParts.push({ text: `SCREEN ${index + 1}: Name="${screen.name}" (ID: ${screen.name.toUpperCase().replace(/\s+/g, '_')})${hotspotDesc}` });
       contentsParts.push({ inlineData: { mimeType: screen.type, data: base64Data } });
    });

    // Add the specific user prompt
    contentsParts.push({ text: `USER JOURNEY INSTRUCTIONS: ${promptDetails || "Connect these screens using the provided interaction zones."}` });

    const systemPrompt = `
      You are an elite Frontend Engineer specializing in "Multi-Screen Hybrid Prototypes".
      Your task is to take multiple static UI screenshots and stitch them into a SINGLE functional React application with navigation.

      ### ARCHITECTURE PATTERN
      You must use the following structural pattern:

      \`\`\`jsx
      // 1. Define Screen Constants
      const SCREENS = {
        HOME: 'home',
        DETAILS: 'details',
        // ... map all provided screens here using their logical names
      };

      // 2. Main App Component
      export default function App() {
        const [currentScreen, setCurrentScreen] = useState(SCREENS.HOME); // Set sensible default

        const navigateTo = (screen) => setCurrentScreen(screen);

        return (
          <div className="w-full h-screen bg-black flex justify-center overflow-hidden">
             {/* Render the active screen component */}
             {currentScreen === SCREENS.HOME && <ScreenHome onNavigate={navigateTo} />}
             {currentScreen === SCREENS.DETAILS && <ScreenDetails onNavigate={navigateTo} />}
          </div>
        );
      }

      // 3. Screen Components (Repeated for EACH uploaded image)
      const ScreenHome = ({ onNavigate }) => {
        return (
          <div className="relative w-full max-w-screen-xl mx-auto h-full font-sans scroll-smooth overflow-y-auto">
            {/* Background Image - Use placeholders strictly mapped to the provided order */}
            <img 
              src="PLACEHOLDER_IMG_0" 
              alt="UI Background" 
              className="w-full h-auto block select-none pointer-events-none" 
            />

            {/* Interactive Overlay */}
            <div className="absolute inset-0">
               {/* PRE-DEFINED HOTSPOTS (Must match provided coordinates EXACTLY) */}
               <div 
                 onClick={() => onNavigate(SCREENS.DETAILS)}
                 className="absolute cursor-pointer hover:bg-white/10 active:scale-[0.98] transition-all"
                 style={{ top: '10%', left: '80%', width: '10%', height: '5%' }} // Example coords
               />
            </div>
            <DebugToggle />
          </div>
        );
      }
      \`\`\`

      ### CRITICAL RULES
      1. **Image Mapping**: You must use \`PLACEHOLDER_IMG_0\` for the first screen provided, \`PLACEHOLDER_IMG_1\` for the second, and so on. DO NOT change this pattern.
      2. **Interaction Logic**: 
         - **PRIORITY**: If "INTERACTION ZONES" are provided in the prompt for a screen, you MUST generate \`div\`s with \`onClick\` handlers using the EXACT percentages provided (top, left, width, height).
         - If no specific zones are listed, infer logical connections from the user's text description.
      3. **Positioning**: Use \`absolute\` positioning with **PERCENTAGES** for all interactive zones.
      4. **Visuals**: 
         - Invisible default backgrounds (\`bg-transparent\`).
         - **REQUIRED**: \`active:scale-[0.95] active:bg-blue-500/20\` on all clickable areas for feedback.
         - **SCROLLING**: Ensure the root container of each screen component has \`scroll-smooth\` to handle internal links if generated.
      5. **Components**:
         - Create a distinct functional component for EACH screen provided.
         - All screens must support the 'Overlay' architecture (Image + Absolute Children).

      ### OUTPUT
      Return a JSON object containing the React code. The root component MUST be default exported or named \`App\`.
    `;

    const response = await ai.models.generateContent({
      model: modelId,
      contents: { parts: contentsParts },
      config: {
        systemInstruction: systemPrompt,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            code: { type: Type.STRING, description: "The full React component code including App and all Screen components." },
            explanation: { type: Type.STRING, description: "Summary of the flow and connections wired up." }
          }
        }
      }
    });

    const text = response.text;
    if (!text) throw new Error("No response text from Gemini");

    return JSON.parse(text) as GeneratedResponse;

  } catch (error) {
    console.error("Gemini API Error:", error);
    throw error;
  }
};
