import { useState, useEffect, useMemo } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { ArrowLeft, MapPin, Navigation, Footprints, AlertCircle, Loader2, Move, Plus, Minus, Layers } from "lucide-react";

// --- 1. CONFIGURATION ---

const BUILDING_FILES: Record<string, string[]> = {
    "MC": [
        "MCGraph_floor2.json",
        "MCGraph_floor3.json",
        "MCGraph_floor4.json",
        "MCGraph_floor5.json"
    ],
    "UCC": [
        "UCCGraph_floor1.json", // Basement (L01)
        "UCCGraph_floor2.json", // Ground (L02)
        "UCCGraph_floor3.json", // 1st (L03)
        "UCCGraph_floor4.json"  // 2nd (L04)
    ]
};

const DEFAULT_ENTRANCES: Record<string, string> = {
    "MC": "ENTRANCE",
    "UCC": "EX.1-L02"
};

// Map file numbers to user-friendly labels
const FLOOR_LABELS: Record<number, string> = {
    1: "B",
    2: "G",
    3: "1",
    4: "2",
    5: "3"
};

const BUILDING_FLOORS: Record<string, number[]> = {
    "MC": [2, 3, 4, 5],
    "UCC": [1, 2, 3, 4],
};

// Scale configuration per building (Meters per Pixel)
const BUILDING_SCALES: Record<string, number> = {
    "MC": 0.0461772,
    "UCC": 0.02,
    "DEFAULT": 0.04
};

// --- 2. PATHFINDING UTILS ---

class PriorityQueue {
    items: { elem: string, priority: number }[];
    constructor() { this.items = []; }
    enqueue(elem: string, priority: number) {
        this.items.push({ elem, priority });
        this.items.sort((a, b) => a.priority - b.priority);
    }
    dequeue() { return this.items.shift(); }
    isEmpty() { return this.items.length === 0; }
}

// Improved Graph Processor (Merges UCC Regex logic + MC hardcoded logic)
function processGraph(nodes: Record<string, any>) {
    const safeConnect = (fromId: string, toId: string) => {
        if (nodes[fromId] && nodes[toId]) {
            if (!nodes[fromId].connections) nodes[fromId].connections = [];
            if (!nodes[fromId].connections.includes(toId)) {
                nodes[fromId].connections.push(toId);
            }
        }
    };

    // 1. Dynamic Regex approach (Best for UCC and uniformly named nodes)
    const groups: Record<string, Record<number, string>> = {};

    Object.keys(nodes).forEach(id => {
        let base = "";
        let floor = -1;

        // UCC Pattern: Something-L02
        const matchUCC = id.match(/^(.*)-L0?(\d+)$/);
        // MC Pattern: Something-2 (Simple suffix)
        const matchMC = id.match(/^(.*)-(\d+)$/);

        if (matchUCC) {
            base = matchUCC[1];
            floor = parseInt(matchUCC[2]);
        } else if (matchMC) {
            base = matchMC[1];
            floor = parseInt(matchMC[2]);
        }

        if (base && floor !== -1) {
            if (!groups[base]) groups[base] = {};
            groups[base][floor] = id;
        }
    });

    // Connect sequential floors within groups
    Object.keys(groups).forEach(base => {
        const floorNums = Object.keys(groups[base]).map(Number).sort((a, b) => a - b);
        for (let i = 0; i < floorNums.length - 1; i++) {
            const lowerId = groups[base][floorNums[i]];
            const upperId = groups[base][floorNums[i+1]];
            safeConnect(lowerId, upperId);
            safeConnect(upperId, lowerId);
        }
    });

    // 2. Ensure all defined connections in JSON are bidirectional
    Object.keys(nodes).forEach(nodeId => {
        const node = nodes[nodeId];
        if (node.connections) {
            node.connections.forEach((neighborId: string) => {
                safeConnect(neighborId, nodeId);
            });
        }
    });

    return nodes;
}

function calculateRealDistance(node1: any, node2: any, scale: number) {
    const dx = node2.x - node1.x;
    const dy = node2.y - node1.y;
    return Math.sqrt(dx * dx + dy * dy) * scale;
}

function heuristic(node1: any, node2: any, scale: number) {
    // 3.65m is avg floor height
    return calculateRealDistance(node1, node2, scale) + Math.abs(node1.floor - node2.floor) * 3.6576;
}
function reconstructPath(cameFrom: Record<string, string>, current: string) {
    const path = [current];
    while (cameFrom[current]) {
        current = cameFrom[current];
        path.unshift(current);
    }
    return path;
}

function astar(graph: Record<string, any>, start: string, goal: string, scale: number) {
    if (!graph[start] || !graph[goal]) return null;

    const openSet = new PriorityQueue();
    const cameFrom: Record<string, string> = {};
    const gn: Record<string, number> = {};
    const fn: Record<string, number> = {};

    Object.keys(graph).forEach(key => { gn[key] = Infinity; fn[key] = Infinity; });

    gn[start] = 0;
    fn[start] = heuristic(graph[start], graph[goal], scale);
    openSet.enqueue(start, fn[start]);

    while (!openSet.isEmpty()) {
        const current = openSet.dequeue()?.elem;
        if (!current) break;
        if (current === goal) return reconstructPath(cameFrom, current);

        const currentNode = graph[current];
        if (!currentNode.connections) continue;

        for (const neighbor of currentNode.connections) {
            if (!graph[neighbor]) continue;
            const tentativeGn = gn[current] + calculateRealDistance(currentNode, graph[neighbor], scale);
            if (tentativeGn < gn[neighbor]) {
                cameFrom[neighbor] = current;
                gn[neighbor] = tentativeGn;
                fn[neighbor] = gn[neighbor] + heuristic(graph[neighbor], graph[goal], scale);
                openSet.enqueue(neighbor, fn[neighbor]);
            }
        }
    }
    return null;
}

// --- 3. DETAILED INSTRUCTION LOGIC ---

function getFloorName(floorNum: number) {
    const labels: Record<number, string> = { 1: 'Basement', 2: 'Ground', 3: '1st', 4: '2nd', 5: '3rd' };
    return labels[floorNum] ? `${labels[floorNum]} Floor` : `Level ${floorNum}`;
}

function getFeatureName(id: string, type: string) {
    if (type === 'stairs') {
        const base = id.replace(/-L?0?\d+$/, '').replace(/^ST\.?/, '');
        return `Stairwell ${base}`;
    }
    if (type === 'elevator') {
        const base = id.replace(/-L?0?\d+$/, '').replace(/^ELEV\.?/, '').replace(/^EL/, '');
        return `Elevator ${base}`;
    }
    // Handle Hallways
    if (type === 'hallway' || id.startsWith("H-") || id.startsWith("TA.")) {
        // Just return the raw ID for clarity, or clean it up if preferred
        // e.g., "H-TA107" -> "Hallway TA107"
        const cleanName = id.replace(/^H-/, '');
        return `Hallway ${cleanName}`;
    }
    return id;
}

function formatDistance(distanceInM: number) {
    if (distanceInM < 1) return Math.round(distanceInM * 100) + ' cm';
    if (distanceInM < 10) return distanceInM.toFixed(1) + ' m';
    return Math.round(distanceInM) + ' m';
}

function calculateDirection(prevNode: any, currentNode: any, nextNode: any) {
    if (!prevNode || !currentNode || !nextNode) return 'continue';

    const vector1 = { x: currentNode.x - prevNode.x, y: currentNode.y - prevNode.y };
    const vector2 = { x: nextNode.x - currentNode.x, y: nextNode.y - currentNode.y };

    const crossProduct = vector1.x * vector2.y - vector1.y * vector2.x;
    const dotProduct = vector1.x * vector2.x + vector1.y * vector2.y;
    const magnitude1 = Math.sqrt(vector1.x * vector1.x + vector1.y * vector1.y);
    const magnitude2 = Math.sqrt(vector2.x * vector2.x + vector2.y * vector2.y);

    if (magnitude1 === 0 || magnitude2 === 0) return 'continue';

    const rawCos = dotProduct / (magnitude1 * magnitude2);
    const limitedCos = Math.max(-1, Math.min(1, rawCos));
    const angle = Math.acos(limitedCos) * (180 / Math.PI);

    if (angle < 20) return 'straight';
    if (angle > 160) return 'back';

    if (crossProduct > 0) return 'right';
    if (crossProduct < 0) return 'left';

    return 'straight';
}

function generateDetailedInstructions(graph: Record<string, any>, path: string[], scale: number) {
    if (!path || path.length === 0) return [];

    const instructions: any[] = [];
    let currentFloor = graph[path[0]].floor;

    const isEntrance = (id: string) => id === '1A.1' || id === 'ENTRANCE' || id === 'EX.1-L02';

    let startLabel = isEntrance(path[0]) ? 'Main Entrance' : `Room ${path[0]}`;

    instructions.push({
        type: 'start',
        text: `Start at ${startLabel}`,
        floor: currentFloor,
        room: path[0],
        icon: <MapPin size={18} />
    });

    for (let i = 1; i < path.length; i++) {
        const prevNode = graph[path[i - 1]];
        const currNode = graph[path[i]];
        const nextNode = i < path.length - 1 ? graph[path[i + 1]] : null;

        let segmentDistance = 0;
        if (prevNode) segmentDistance = calculateRealDistance(prevNode, currNode, scale);

        if (currNode.type === 'stairs') {
            if (currNode.floor !== currentFloor) {
                const direction = currNode.floor > currentFloor ? 'UP' : 'DOWN';
                const stairName = getFeatureName(path[i], 'stairs');
                instructions.push({
                    type: 'stairs',
                    text: `Take ${stairName} ${direction} to ${getFloorName(currNode.floor)}`,
                    floor: currNode.floor,
                    room: path[i],
                    icon: <Footprints size={18} />
                });
                currentFloor = currNode.floor;
            }
            continue;
        }

        if (currNode.type === 'elevator') {
            if (currNode.floor !== currentFloor) {
                const elevName = getFeatureName(path[i], 'elevator');
                instructions.push({
                    type: 'elevator',
                    text: `Take ${elevName} to ${getFloorName(currNode.floor)}`,
                    floor: currNode.floor,
                    room: path[i],
                    icon: <Footprints size={18} />
                });
                currentFloor = currNode.floor;
            }
            continue;
        }

        if (prevNode && nextNode && currNode.floor === currentFloor) {
            const turnDir = calculateDirection(prevNode, currNode, nextNode);
            const nextSegmentDistance = calculateRealDistance(currNode, nextNode, scale);

            if (turnDir === 'left' || turnDir === 'right') {
                let destination = 'hallway';

                // Helper to format destination name
                if (nextNode.type === 'room') {
                    destination = `Room ${path[i+1]}`;
                } else if (nextNode.type === 'stairs') {
                    destination = getFeatureName(path[i+1], 'stairs');
                } else if (nextNode.type === 'elevator') {
                    destination = getFeatureName(path[i+1], 'elevator');
                } else if (nextNode.type === 'hallway' || path[i+1].startsWith("H-") || path[i+1].startsWith("TA.")) {
                    destination = getFeatureName(path[i+1], 'hallway');
                }

                if (i === path.length - 2) destination = 'your destination';

                instructions.push({
                    type: 'navigate',
                    text: `Turn ${turnDir} toward ${destination} (${formatDistance(nextSegmentDistance)})`,
                    floor: currentFloor,
                    room: path[i],
                    icon: <Navigation size={18} />
                });
            }
        }
    }

    const finalRoom = path[path.length - 1];
    let finalLabel = isEntrance(finalRoom) ? 'Main Entrance' : `Room ${finalRoom}`;
    instructions.push({
        type: 'arrive',
        text: `Arrive at ${finalLabel}`,
        floor: graph[finalRoom].floor,
        room: finalRoom,
        icon: <FlagIcon />
    });

    return instructions;
}

const FlagIcon = () => (
    <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><line x1="4" x2="4" y1="22" y2="15"/></svg>
);

// --- 4. DRAGGABLE MAP COMPONENT ---

const DraggableMap = ({
                          buildingCode,
                          floor,
                          setFloor
                      }: {
    buildingCode: string,
    floor: number,
    setFloor: (f: number) => void
}) => {
    const [position, setPosition] = useState({ x: 0, y: 0 });
    const [scale, setScale] = useState(0.2);
    const [isDragging, setIsDragging] = useState(false);
    const [startPos, setStartPos] = useState({ x: 0, y: 0 });

    const imageName = `${buildingCode}Floor0${floor}.png`;
    const imagePath = `/${imageName}`;

    const handleMouseDown = (e: React.MouseEvent) => {
        setIsDragging(true);
        setStartPos({ x: e.clientX - position.x, y: e.clientY - position.y });
    };

    const handleMouseMove = (e: React.MouseEvent) => {
        if (!isDragging) return;
        const newX = e.clientX - startPos.x;
        const newY = e.clientY - startPos.y;
        setPosition({ x: newX, y: newY });
    };

    const handleMouseUp = () => setIsDragging(false);

    const zoomIn = () => setScale(s => Math.min(s * 1.2, 5));
    const zoomOut = () => setScale(s => Math.max(s / 1.2, 0.2));

    const floorsForBuilding = BUILDING_FLOORS[buildingCode] || [];

    return (
        <div style={{position: 'relative', marginBottom: '1rem'}}>
            <div
                style={{
                    width: '100%',
                    height: '400px',
                    overflow: 'hidden',
                    border: '1px solid #e5e7eb',
                    borderTopLeftRadius: '0.75rem',
                    borderTopRightRadius: '0.75rem',
                    position: 'relative',
                    backgroundColor: '#e5e5e5',
                    cursor: isDragging ? 'grabbing' : 'grab',
                }}
                onMouseDown={handleMouseDown}
                onMouseMove={handleMouseMove}
                onMouseUp={handleMouseUp}
                onMouseLeave={handleMouseUp}
            >
                <div style={{
                    position: 'absolute', top: 10, right: 10, zIndex: 20,
                    display: 'flex', flexDirection: 'column', gap: '5px'
                }}>
                    <button onClick={(e) => { e.stopPropagation(); zoomIn(); }} style={{background: 'white', border: '1px solid #ccc', borderRadius: '4px', padding: '5px', cursor: 'pointer', display: 'flex'}}><Plus size={20}/></button>
                    <button onClick={(e) => { e.stopPropagation(); zoomOut(); }} style={{background: 'white', border: '1px solid #ccc', borderRadius: '4px', padding: '5px', cursor: 'pointer', display: 'flex'}}><Minus size={20}/></button>
                </div>

                <div style={{
                    position: 'absolute', top: 10, left: 10, zIndex: 10,
                    background: 'rgba(255,255,255,0.8)', padding: '4px 8px',
                    borderRadius: '4px', fontSize: '0.75rem', pointerEvents: 'none',
                    display: 'flex', alignItems: 'center', gap: '4px'
                }}>
                    <Move size={12}/> Drag to pan
                </div>

                <img
                    src={imagePath}
                    alt={`${buildingCode} Floor ${floor}`}
                    draggable={false}
                    style={{
                        position: 'absolute',
                        top: '50%',
                        left: '50%',
                        transform: `translate(calc(-50% + ${position.x}px), calc(-50% + ${position.y}px)) scale(${scale})`,
                        maxWidth: 'none',
                        userSelect: 'none',
                        transition: isDragging ? 'none' : 'transform 0.1s ease-out'
                    }}
                    onError={(e) => {
                        (e.target as HTMLImageElement).style.display = 'none';
                        (e.target as HTMLImageElement).parentElement!.innerHTML += `<div style="position:absolute; top:50%; left:50%; transform:translate(-50%,-50%); text-align:center;">Image not found: ${imageName}</div>`;
                    }}
                />
            </div>

            <div style={{
                display: 'flex',
                background: 'white',
                border: '1px solid #e5e7eb',
                borderTop: 'none',
                borderBottomLeftRadius: '0.75rem',
                borderBottomRightRadius: '0.75rem',
                overflow: 'hidden'
            }}>
                <div style={{padding: '0.75rem 1rem', display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#6b7280', fontSize: '0.875rem', borderRight: '1px solid #eee'}}>
                    <Layers size={16}/>
                    <span>Floor</span>
                </div>
                <div style={{display: 'flex', flex: 1, overflowX: 'auto'}}>
                    {floorsForBuilding.map(f => (
                        <button
                            key={f}
                            onClick={() => setFloor(f)}
                            style={{
                                flex: 1,
                                minWidth: '40px',
                                border: 'none',
                                background: floor === f ? '#f3f4f6' : 'white',
                                color: floor === f ? '#5f249f' : '#6b7280',
                                fontWeight: floor === f ? 'bold' : 'normal',
                                cursor: 'pointer',
                                padding: '0.75rem',
                                transition: 'background-color 0.2s',
                                borderLeft: '1px solid #f3f4f6'
                            }}
                        >
                            {FLOOR_LABELS[f] || f}
                        </button>
                    ))}
                </div>
            </div>
        </div>
    );
};

// --- 5. MAIN COMPONENT ---

export default function IndoorNavigation() {
    const location = useLocation();
    const navigate = useNavigate();
    const buildingInfo = location.state?.building;

    const [graph, setGraph] = useState<Record<string, any>>({});
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    // Start Room State
    const [startRoom, setStartRoom] = useState("");
    const [destRoom, setDestRoom] = useState("");

    // View state
    const [viewFloor, setViewFloor] = useState(2);

    const [pathResult, setPathResult] = useState<{ path: string[], distance: number, time: number, instructions: any[] } | null>(null);

    // Get active scale
    const activeScale = buildingInfo?.code ? (BUILDING_SCALES[buildingInfo.code] || BUILDING_SCALES.DEFAULT) : BUILDING_SCALES.DEFAULT;

    // --- LOAD GRAPH DATA ---
    useEffect(() => {
        const loadBuildingData = async () => {
            if (!buildingInfo?.code) return;
            const code = buildingInfo.code;
            const files = BUILDING_FILES[code];

            if (!files || files.length === 0) {
                setError(`No floor plans found for ${code}`);
                setLoading(false);
                return;
            }

            try {
                const responses = await Promise.all(files.map(f => fetch(f)));
                const validResponses = responses.filter(r => r.ok);
                if (validResponses.length === 0) throw new Error("Could not load any graph files.");

                const jsons = await Promise.all(validResponses.map(r => r.json()));
                let mergedGraph = {};
                jsons.forEach(json => { mergedGraph = { ...mergedGraph, ...json }; });

                const processedGraph = processGraph(mergedGraph);
                setGraph(processedGraph);

                // Set default entrance
                const defaultEntrance = DEFAULT_ENTRANCES[code];
                if (defaultEntrance && processedGraph[defaultEntrance]) {
                    setStartRoom(defaultEntrance);
                    setViewFloor(processedGraph[defaultEntrance].floor);
                } else if (BUILDING_FLOORS[code] && BUILDING_FLOORS[code].length > 0) {
                    setViewFloor(BUILDING_FLOORS[code][0]);
                }

                setLoading(false);
            } catch (err) {
                console.error("Graph Load Error:", err);
                setError("Failed to load building data.");
                setLoading(false);
            }
        };
        loadBuildingData();
    }, [buildingInfo]);

    // Update view floor when start room changes
    useEffect(() => {
        if (graph[startRoom]) {
            setViewFloor(graph[startRoom].floor);
        }
    }, [startRoom, graph]);

    const roomOptions = useMemo(() => {
        return Object.keys(graph)
            .filter(key => {
                const type = graph[key].type;
                return (type === 'room' || type === 'washroom' || type === 'kitchen' || type === 'gradClub');
            })
            .sort();
    }, [graph]);

    const handleFindPath = () => {
        if (!startRoom || !destRoom) return;

        const path = astar(graph, startRoom, destRoom, activeScale);

        if (path) {
            let totalDist = 0;
            for(let i=1; i<path.length; i++) {
                totalDist += calculateRealDistance(graph[path[i-1]], graph[path[i]], activeScale);
            }
            const time = Math.ceil(totalDist / 4.5 * 60);
            const instructions = generateDetailedInstructions(graph, path, activeScale);

            setPathResult({
                path,
                distance: Math.round(totalDist),
                time: Math.ceil(time/60),
                instructions
            });
            // Switch view to start floor
            setViewFloor(graph[startRoom].floor);
        } else {
            alert("No valid path found between these locations.");
        }
    };

    return (
        <div className="app-container">
            <header className="app-header">
                <div className="header-brand">
                    <button onClick={() => navigate("/")} className="icon-button">
                        <ArrowLeft />
                    </button>
                    <span style={{marginLeft: '10px'}}>{buildingInfo?.code || "Indoor"} Navigation</span>
                </div>
            </header>

            <main className="main-content">
                <div style={{ padding: '1rem' }}>

                    {loading && (
                        <div style={{textAlign: 'center', padding: '2rem', color: '#6b7280'}}>
                            <Loader2 className="animate-spin" style={{margin: '0 auto 1rem auto'}} />
                            <p>Loading Building Map...</p>
                        </div>
                    )}

                    {!loading && error && (
                        <div style={{ background: '#fee2e2', color: '#b91c1c', padding: '1rem', borderRadius: '0.5rem'}}>
                            <div style={{display:'flex', gap:'0.5rem', alignItems:'center'}}>
                                <AlertCircle size={20} />
                                <p style={{margin: 0}}>{error}</p>
                            </div>
                        </div>
                    )}

                    {!loading && !error && (
                        <>
                            {/* MAP PREVIEW & FLOOR SELECTOR */}
                            <div style={{marginBottom: '0.5rem'}}>
                                <h3 style={{margin: '0 0 0.5rem 0', color: '#374151', fontSize: '1rem'}}>Floor Plan</h3>
                                <DraggableMap
                                    buildingCode={buildingInfo?.code || "MC"}
                                    floor={viewFloor}
                                    setFloor={setViewFloor}
                                />
                            </div>

                            {/* CONTROLS */}
                            <div style={{
                                background: 'white',
                                padding: '1.5rem',
                                borderRadius: '1rem',
                                boxShadow: '0 4px 6px rgba(0,0,0,0.1)',
                                marginBottom: '1rem'
                            }}>
                                <h3 style={{marginTop: 0, color: '#5f249f'}}>Find a Room</h3>

                                <div className="search-input-group" style={{ marginBottom: '1rem' }}>
                                    <div className="search-input-container">
                                        <MapPin className="search-icon-inside" size={16} />
                                        <select
                                            className="search-input"
                                            value={startRoom}
                                            onChange={(e) => setStartRoom(e.target.value)}
                                            style={{ appearance: 'none' }}
                                        >
                                            <option value={DEFAULT_ENTRANCES[buildingInfo?.code] || ""}>
                                                Entrance ({DEFAULT_ENTRANCES[buildingInfo?.code] || "Main"})
                                            </option>
                                            <option value="">Select Other...</option>
                                            {roomOptions.map(r => <option key={r} value={r}>{r}</option>)}
                                        </select>
                                    </div>
                                </div>

                                <div className="search-input-group" style={{ marginBottom: '1rem' }}>
                                    <div className="search-input-container">
                                        <Navigation className="search-icon-inside" size={16} />
                                        <select
                                            className="search-input"
                                            value={destRoom}
                                            onChange={(e) => setDestRoom(e.target.value)}
                                            style={{ appearance: 'none' }}
                                        >
                                            <option value="">Destination...</option>
                                            {roomOptions.map(r => <option key={r} value={r}>{r}</option>)}
                                        </select>
                                    </div>
                                </div>

                                <button
                                    className="search-go-button"
                                    style={{ width: '100%', background: '#5f249f', color: 'white' }}
                                    onClick={handleFindPath}
                                >
                                    Get Directions
                                </button>
                            </div>

                            {/* RESULTS CARD */}
                            {pathResult && (
                                <div style={{
                                    background: 'white',
                                    padding: '1.5rem',
                                    borderRadius: '1rem',
                                    boxShadow: '0 4px 6px rgba(0,0,0,0.1)'
                                }}>
                                    <div style={{ display: 'flex', justifyContent: 'space-around', marginBottom: '1.5rem' }}>
                                        <div style={{textAlign: 'center'}}>
                                            <div style={{color: '#6b7280', fontSize: '0.8rem'}}>Estimated Time</div>
                                            <div style={{fontWeight: 'bold', fontSize: '1.2rem', color: '#5f249f'}}>
                                                {(pathResult.time)/2-1} min
                                            </div>
                                        </div>
                                        <div style={{width: '1px', background: '#e5e7eb'}}></div>
                                        <div style={{textAlign: 'center'}}>
                                            <div style={{color: '#6b7280', fontSize: '0.8rem'}}>Estimated Distance</div>
                                            <div style={{fontWeight: 'bold', fontSize: '1.2rem', color: '#5f249f'}}>
                                                {pathResult.distance} m
                                            </div>
                                        </div>
                                    </div>

                                    <h4 style={{marginBottom: '1rem', borderBottom: '1px solid #eee', paddingBottom: '0.5rem'}}>
                                        Turn-by-Turn
                                    </h4>

                                    <div className="instructions-list">
                                        {pathResult.instructions.map((inst, idx) => (
                                            <div key={idx} style={{
                                                display: 'flex',
                                                alignItems: 'center',
                                                gap: '10px',
                                                marginBottom: '10px',
                                                padding: '10px',
                                                background: '#f9fafb',
                                                borderRadius: '8px'
                                            }}>
                                                <div style={{color: '#5f249f'}}>{inst.icon}</div>
                                                <div style={{flex: 1}}>
                                                    <span style={{fontSize: '0.95rem', display: 'block'}}>{inst.text}</span>
                                                    {inst.floor && (
                                                        <span style={{fontSize: '0.75rem', color: '#6b7280'}}>
                                                            {getFloorName(inst.floor)}
                                                        </span>
                                                    )}
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </>
                    )}
                </div>
            </main>
        </div>
    );
}