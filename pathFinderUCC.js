// ==========================
// Priority Queue for A*
// ==========================
class PriorityQueue {
    constructor() {
        this.items = [];
    }
    
    enqueue(elem, priority) {
        this.items.push({ elem, priority });
        this.items.sort((a, b) => a.priority - b.priority);
    }
    
    dequeue() {
        return this.items.shift();
    }
    
    isEmpty() {
        return this.items.length === 0;
    }
}

let buildingGraph = {};
let graphReady = false;

// ==========================
// LOAD UCC FLOOR JSON FILES
// ==========================
async function loadBuildingGraph() {
    const files = [
        "UCCGraph_floor1.json", // UCC Ground (L01)
        "UCCGraph_floor2.json", // UCC First (L02)
        "UCCGraph_floor3.json", // UCC Second (L03)
        "UCCGraph_floor4.json"  // UCC Third (L04)
    ];

    try {
        const responses = await Promise.all(files.map(f => fetch(f)));

        responses.forEach((res, i) => {
            if (!res.ok)
                throw new Error(`Failed to load ${files[i]}`);
        });

        const floorGraphs = await Promise.all(responses.map(res => res.json()));

        // Combine all floors into one graph
        buildingGraph = {};
        floorGraphs.forEach(graph => {
            for (const [id, node] of Object.entries(graph)) {
                buildingGraph[id] = node;
            }
        });

        addVerticalConnections_UCC();   
        bidirectionalConnections();  

        graphReady = true;
    } catch (err) {
        console.error("Error loading UCC building graph:", err);
    }
}

loadBuildingGraph();

// ==========================
// SCALE — scale is not accurate however it is the closest to the average size of a hallway
// ==========================
const SCALE_CONFIG = {
    meterPerPixel: 0.02,     
    pixelsPerMeter: 1 / 0.02
};

function pixelsToMeter(px) {
    return px * SCALE_CONFIG.meterPerPixel;
}

function calculateRealDistance(n1, n2) {
    const dx = n2.x - n1.x;
    const dy = n2.y - n1.y;
    return pixelsToMeter(Math.sqrt(dx*dx + dy*dy));
}

// ==========================
// MAKE CONNECTIONS TWO-WAY
// ==========================
function bidirectionalConnections() {
    for (const [id, node] of Object.entries(buildingGraph)) {
        if (!Array.isArray(node.connections)) continue;

        node.connections.forEach(neighborId => {
            const neighbor = buildingGraph[neighborId];
            if (!neighbor) return;

            if (!Array.isArray(neighbor.connections))
                neighbor.connections = [];

            if (!neighbor.connections.includes(id))
                neighbor.connections.push(id);
        });
    }
}

// ================================================================
// UCC VERTICAL CONNECTOR LOGIC
// ================================================================
function addVerticalConnections_UCC() {
    function connect(a, b) {
        if (!buildingGraph[a] || !buildingGraph[b]) return;

        if (!buildingGraph[a].connections.includes(b))
            buildingGraph[a].connections.push(b);

        if (!buildingGraph[b].connections.includes(a))
            buildingGraph[b].connections.push(a);
    }

    const groups = {};

    // matching the order of the node ids
    for (const [id, node] of Object.entries(buildingGraph)) {
        const match = id.match(/^(.*)-L(\d+)$/);
        if (!match) continue;

        const base = match[1]; 
        const floorNum = parseInt(match[2]);

        if (!groups[base]) groups[base] = {};
        groups[base][floorNum] = id;
    }

    // Connect sequential floors
    for (const base in groups) {
        const floors = Object.keys(groups[base]).map(Number).sort((a,b)=>a-b);

        for (let i = 0; i < floors.length - 1; i++) {
            const lower = groups[base][floors[i]];
            const upper = groups[base][floors[i+1]];

            connect(lower, upper);
        }
    }
}

// ==========================
// HEURISTIC FOR A*
// ==========================
function heuristic(n1, n2) {
    const horizontal = calculateRealDistance(n1, n2);
    const floorPenalty = Math.abs(n1.floor - n2.floor) * 4;
    return horizontal + floorPenalty;
}

function distance(n1, n2) {
    const horizontal = calculateRealDistance(n1, n2);
    const floorPenalty = Math.abs(n1.floor - n2.floor) * 4;
    return horizontal + floorPenalty;
}

// ==========================
// A* PATHFINDING Algorithm method
// ==========================
function astar(start, goal) {
    if (!buildingGraph[start] || !buildingGraph[goal]) return null;

    const open = new PriorityQueue();
    const cameFrom = {};
    const g = {};
    const f = {};

    for (const id in buildingGraph) {
        g[id] = Infinity;
        f[id] = Infinity;
    }

    g[start] = 0;
    f[start] = heuristic(buildingGraph[start], buildingGraph[goal]);
    open.enqueue(start, f[start]);

    while (!open.isEmpty()) {
        const current = open.dequeue().elem;

        if (current === goal)
            return reconstructPath(cameFrom, current);

        for (const neighborId of buildingGraph[current].connections) {
            const neighbor = buildingGraph[neighborId];
            if (!neighbor) continue;

            const tentative = g[current] + distance(buildingGraph[current], neighbor);

            if (tentative < g[neighborId]) {
                cameFrom[neighborId] = current;
                g[neighborId] = tentative;
                f[neighborId] = tentative + heuristic(neighbor, buildingGraph[goal]);
                open.enqueue(neighborId, f[neighborId]);
            }
        }
    }

    return null;
}

function reconstructPath(cameFrom, current) {
    const path = [current];
    while (cameFrom[current]) {
        current = cameFrom[current];
        path.unshift(current);
    }
    return path;
}

// ==========================
// FLOOR NAME TRANSLATION
// ==========================
function getFloorName(f) {
    const names = {
        1: "Ground Floor (L01)",
        2: "First Floor (L02)",
        3: "Second Floor (L03)",
        4: "Third Floor (L04)"
    };
    return names[f] || `Floor ${f}`;
}

// ==========================
// TURN DIRECTION CALCULATION
// ==========================
function calculateDirection(prevNode, currentNode, nextNode) {
    if (!prevNode || !currentNode || !nextNode) return "straight";

    const v1 = { x: currentNode.x - prevNode.x, y: currentNode.y - prevNode.y };
    const v2 = { x: nextNode.x - currentNode.x, y: nextNode.y - currentNode.y };

    const cross = v1.x * v2.y - v1.y * v2.x;
    const dot = v1.x * v2.x + v1.y * v2.y;

    if (cross > 0) return "right";
    if (cross < 0) return "left";
    return "straight";
}

// ==========================
// INSTRUCTION GENERATOR
// ==========================
function generateInstructions(path) {
    const steps = [];
    let total = 0;

    for (let i = 0; i < path.length - 1; i++) {
        const idA = path[i];
        const idB = path[i + 1];

        const nodeA = buildingGraph[idA];
        const nodeB = buildingGraph[idB];

        const d = calculateRealDistance(nodeA, nodeB);
        total += d;

        // Floor change
        if (nodeA.floor !== nodeB.floor) {
            if (nodeB.type === "stairs") {
                steps.push(`Take stairs (${idB}) to ${getFloorName(nodeB.floor)} — (~${d.toFixed(1)} m)`);
            } else if (nodeB.type === "elevator") {
                steps.push(`Take elevator (${idB}) to ${getFloorName(nodeB.floor)} — (~${d.toFixed(1)} m)`);
            }
            continue;
        }

        // Same floor walking
        if (nodeB.type === "hallway") {
            steps.push(`Walk through hallway ${idB} — (~${d.toFixed(1)} m)`);
        }
        else if (nodeB.type === "room") {
            steps.push(`Proceed to room ${idB} — (~${d.toFixed(1)} m)`);
        }
        else {
            steps.push(`Move to ${idB} — (~${d.toFixed(1)} m)`);
        }
    }

    steps.push(`Arrive at ${path[path.length - 1]}`);
    steps.push(`\nTotal estimated distance: ${total.toFixed(1)} meters`);

    return steps;
}


// ==========================
// UI HANDLER
// ==========================
function findPath() {
    const start = document.getElementById("startRoom").value.trim().toUpperCase();
    const end   = document.getElementById("destRoom").value.trim().toUpperCase();
    const resultsDiv = document.getElementById("results");

    if (!buildingGraph[start]) {
        resultsDiv.innerHTML = `<p style="color:red;">Start node "${start}" not found.</p>`;
        return;
    }
    if (!buildingGraph[end]) {
        resultsDiv.innerHTML = `<p style="color:red;">Destination "${end}" not found.</p>`;
        return;
    }

    const path = astar(start, end);
    if (!path) {
        resultsDiv.innerHTML = `<p style="color:red;">No path found.</p>`;
        return;
    }

    const instructions = generateInstructions(path);

    // DISPLAY
    let html = `<h3>Path from ${start} → ${end}</h3><ul>`;
    instructions.forEach(step => {
        html += `<li>${step}</li>`;
    });
    html += `</ul>`;

    resultsDiv.innerHTML = html;
}

document.addEventListener("DOMContentLoaded", () => {
    console.log("UCC Navigator loaded.");
});
