/**
 * Pathfinder implementation for Middlesex college using A* search for optimal path from starting location to target.
 */

// Instantiate the Priority Queue
class PriorityQueue {
    constructor() {
        this.items = [];
    }
    
    enqueue(elem, priority) {
        this.items.push({ elem: elem, priority: priority });
        this.items.sort(function(a, b) {
            return a.priority - b.priority;
        });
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

async function loadBuildingGraph() {
    const files = [
        'buildingGraph_floor2.json',
        'buildingGraph_floor3.json',
        'buildingGraph_floor4.json',
        'buildingGraph_floor5.json'
    ];

    try {
        const responses = await Promise.all(files.map(function(f) { return fetch(f); }));

        responses.forEach(function(res, i) {
            if (!res.ok) {
                throw new Error('Failed to load ' + files[i] + ': ' + res.status + ' ' + res.statusText);
            }
        });

        const floorGraphs = await Promise.all(responses.map(function(res) { return res.json(); }));

        buildingGraph = {};
        floorGraphs.forEach(function(floorGraph, index) {
            const fileName = files[index];
            for (const entry of Object.entries(floorGraph)) {
                const id = entry[0];
                const node = entry[1];

                if (buildingGraph[id]) {
                    console.warn('Duplicate node id "' + id + '" found when loading ' + fileName + '. Overwriting previous definition.');
                }
                buildingGraph[id] = node;
            }
        });

        addVerticalConnections();
        bidirectionalConnections();

        graphReady = true;
    } catch (err) {
        console.error('Error loading building graph:', err);
    }
}

function init() {
    loadBuildingGraph();
}

init();

// Scale config which stores conversion factors between pixels on the map and real-world meters.
const SCALE_CONFIG = {
    pixelsPerMeter: 6.6,
    meterPerPixel: 0.0461772,
    unit: 'meter'
};

// Convert Euclidean distance in pixels between two nodes pixel distance to real distance using the SCALE_CONFIG
function pixelsToMeter(pixelDistance) {
    return pixelDistance * SCALE_CONFIG.meterPerPixel;
}

// Calculate real distance between two nodes
function calculateRealDistance(node1, node2) {
    const dx = node2.x - node1.x;
    const dy = node2.y - node1.y;
    const pixelDistance = Math.sqrt(dx * dx + dy * dy);
    return pixelsToMeter(pixelDistance);
}

// Format distance for display 
function formatDistance(distanceInM) {
    if (distanceInM < 1) {
        return Math.round(distanceInM * 100) + ' cm';
    } else if (distanceInM < 10) {
        return distanceInM.toFixed(1) + ' meter';
    } else {
        return Math.round(distanceInM) + ' meter';
    }
}

// Adds edges between nodes that represent the same stair/elevator shaft across floors.
function addVerticalConnections() {
    function safeConnect(fromId, toId) {
        const from = buildingGraph[fromId];
        const to = buildingGraph[toId];
        if (!from || !to) {
            return;
        }

        if (!Array.isArray(from.connections)) {
            from.connections = [];
        }
        if (!from.connections.includes(toId)) {
            from.connections.push(toId);
        }
    }

    // Generic helper for a stair or elevator "shaft"
    function connectShaft(baseId) {
        const ids = [
            baseId + '-2', // floor 2
            baseId + '-3', // floor 3
            baseId + '-4', // floor 4
            baseId + '-5'  // floor 5
        ];

        // Connect adjacent floors: 2↔3, 3↔4, 4↔5
        for (let i = 0; i < ids.length - 1; i++) {
            const lower = ids[i];
            const upper = ids[i + 1];
            if (buildingGraph[lower] && buildingGraph[upper]) {
                safeConnect(lower, upper);
                safeConnect(upper, lower);
            }
        }
    }

    // Stairs shafts
    const stairShafts = ['ST.1', 'ST.2', 'ST.3', 'ST.5'];
    stairShafts.forEach(function(id) {
        connectShaft(id);
    });

    connectShaft('ELEV.A');
    connectShaft('ELEV.C');
}

// Make sure every connection is bidirectional/ connection is two-way.
function bidirectionalConnections() {
    for (const entry of Object.entries(buildingGraph)) {
        const nodeId = entry[0];
        const node = entry[1];

        if (!Array.isArray(node.connections)) {
            continue;
        }

        node.connections.forEach(function(neighborId) {
            const neighbor = buildingGraph[neighborId];
            if (!neighbor) {
                return;
            }

            if (!Array.isArray(neighbor.connections)) {
                neighbor.connections = [];
            }

            if (!neighbor.connections.includes(nodeId)) {
                neighbor.connections.push(nodeId);
            }
        });
    }
}

// Heuristic function is the estimated cost from node1 to node2 plus a penalty for floor difference (3.6576 m per floor).
function heuristic(node1, node2) {
    const horizontalDistance = calculateRealDistance(node1, node2);
    const floorDiff = Math.abs(node1.floor - node2.floor) * 3.6576;
    return horizontalDistance + floorDiff;
}

// Actual cost between connected nodes
function distance(node1, node2) {
    const horizontalDistance = calculateRealDistance(node1, node2);
    const floorDiff = Math.abs(node1.floor - node2.floor) * 3.6576;
    return horizontalDistance + floorDiff;
}

// A* pathfinding algorithm 
function astar(start, goal) {
    if (!buildingGraph[start] || !buildingGraph[goal]) {
        return null;
    }
    
    const openSet = new PriorityQueue();
    const cameFrom = {};
    const gn = {};
    const fn = {};
    
    for (const nodeId in buildingGraph) {
        gn[nodeId] = Infinity;
        fn[nodeId] = Infinity;
    }
    
    gn[start] = 0;
    fn[start] = heuristic(buildingGraph[start], buildingGraph[goal]);
    openSet.enqueue(start, fn[start]);
    
    while (!openSet.isEmpty()) {
        const current = openSet.dequeue().elem;
        
        if (current === goal) {
            return reconstructPath(cameFrom, current);
        }
        
        const currentNode = buildingGraph[current];
        
        for (const neighbor of currentNode.connections) {
            if (!buildingGraph[neighbor]) {
                continue;
            }
            
            const tentativegn = gn[current] + distance(currentNode, buildingGraph[neighbor]);
            
            if (tentativegn < gn[neighbor]) {
                cameFrom[neighbor] = current;
                gn[neighbor] = tentativegn;
                fn[neighbor] = gn[neighbor] + heuristic(buildingGraph[neighbor], buildingGraph[goal]);
                openSet.enqueue(neighbor, fn[neighbor]);
            }
        }
    }
    
    return null;
}

// Find the nearest node of a given type (e.g., 'washroom') using A* path cost
function findNearestOfType(startId, targetType) {
    if (!buildingGraph[startId]) {
        console.error('Start node "' + startId + '" not found in graph.');
        return null;
    }

    let bestPath = null;
    let bestCost = Infinity;
    let bestTargetId = null;

    for (const entry of Object.entries(buildingGraph)) {
        const nodeId = entry[0];
        const node = entry[1];

        if (node.type !== targetType) {
            continue;
        }

        if (nodeId === startId) {
            continue;
        }

        const path = astar(startId, nodeId);
        if (!path) {
            continue;
        }

        let cost = 0;
        for (let i = 1; i < path.length; i++) {
            const a = buildingGraph[path[i - 1]];
            const b = buildingGraph[path[i]];
            cost += distance(a, b);
        }

        if (cost < bestCost) {
            bestCost = cost;
            bestPath = path;
            bestTargetId = nodeId;
        }
    }

    if (!bestPath) {
        return null;
    }

    return {
        targetId: bestTargetId,
        path: bestPath,
        cost: bestCost
    };
}

// Path reconstruction by rebuilding path from start to current using the cameFrom map
function reconstructPath(cameFrom, current) {
    const path = [current];
    let temp = current;
    while (cameFrom[temp]) {
        temp = cameFrom[temp];
        path.unshift(temp);
    }
    return path;
}

// Gets Floor name 
function getFloorName(floorNum) {
    const floorNames = {
        2: 'Ground Floor (Level 02)',
        3: 'First Floor (Level 03)',
        4: 'Second Floor (Level 04)',
        5: 'Third Floor (Level 05)'
    };

    if (floorNames[floorNum]) {
        return floorNames[floorNum];
    }
    return 'Floor ' + floorNum;
}

// Turn dir (Left, Right, Straight)
function calculateDirection(prevNode, currentNode, nextNode) {
    if (!prevNode || !currentNode || !nextNode) {
        return 'continue';
    }
    
    const vector1 = {
        x: currentNode.x - prevNode.x,
        y: currentNode.y - prevNode.y
    };
    
    const vector2 = {
        x: nextNode.x - currentNode.x,
        y: nextNode.y - currentNode.y
    };
    
    const crossProduct = vector1.x * vector2.y - vector1.y * vector2.x;
    const dotProduct = vector1.x * vector2.x + vector1.y * vector2.y;
    const magnitude1 = Math.sqrt(vector1.x * vector1.x + vector1.y * vector1.y);
    const magnitude2 = Math.sqrt(vector2.x * vector2.x + vector2.y * vector2.y);
    
    if (magnitude1 === 0 || magnitude2 === 0) {
        return 'continue';
    }
    
    const rawCos = dotProduct / (magnitude1 * magnitude2);
    const limitedCos = Math.max(-1, Math.min(1, rawCos));
    const angle = Math.acos(limitedCos) * (180 / Math.PI);
    
    if (angle < 20) {
        return 'straight';
    }
    if (angle > 160) {
        return 'back';
    }
    
    // Flip here because of screen coordinates (y down)
    if (crossProduct > 0) {
        return 'right';
    }
    if (crossProduct < 0) {
        return 'left';
    }
    
    return 'straight';
}

// Generate turn-by-turn instructions
function generateInstructions(path) {
    if (!path || path.length === 0) {
        return [];
    }
    
    const instructions = [];
    let currentFloor = buildingGraph[path[0]].floor;
    
    // Start
    let startLabel;
    if (path[0] === 'ENTRANCE') {
        startLabel = 'Main Entrance';
    } else {
        startLabel = 'Room ' + path[0];
    }

    instructions.push({
        type: 'start',
        text: 'Start at ' + startLabel,
        floor: currentFloor,
        room: path[0],
        distance: 0
    });
    
    for (let i = 1; i < path.length; i++) {
        const prevNode = buildingGraph[path[i - 1]];
        const currNode = buildingGraph[path[i]];
        const nextNode = i < path.length - 1 ? buildingGraph[path[i + 1]] : null;
        
        let segmentDistance = 0;
        if (prevNode) {
            segmentDistance = calculateRealDistance(prevNode, currNode);
        }
        
        // Stairs
        if (currNode.type === 'stairs') {
            if (currNode.floor !== currentFloor) {
                let direction;
                if (currNode.floor > currentFloor) {
                    direction = 'UP';
                } else {
                    direction = 'DOWN';
                }
                const floorChange = Math.abs(currNode.floor - currentFloor);
                instructions.push({
                    type: 'stairs',
                    text: 'Go ' + direction + ' the stairs to ' + getFloorName(currNode.floor) +
                          ' (' + floorChange + ' floor' + (floorChange > 1 ? 's' : '') + ')',
                    floor: currNode.floor,
                    room: path[i],
                    distance: segmentDistance
                });
                currentFloor = currNode.floor;
            }
            continue;
        }
        
        // Elevator
        if (currNode.type === 'elevator') {
            if (currNode.floor !== currentFloor) {
                const floorChange = Math.abs(currNode.floor - currentFloor);
                instructions.push({
                    type: 'elevator',
                    text: 'Take elevator to ' + getFloorName(currNode.floor) +
                          ' (' + floorChange + ' floor' + (floorChange > 1 ? 's' : '') + ')',
                    floor: currNode.floor,
                    room: path[i],
                    distance: 0
                });
                currentFloor = currNode.floor;
            }
            continue;
        }
        
        // Normal movement through same floor
        if (prevNode && nextNode && currNode.floor === currentFloor) {
            const turnDir = calculateDirection(prevNode, currNode, nextNode);
            const nextSegmentDistance = calculateRealDistance(currNode, nextNode);

            // format text
            let destination;
            if (nextNode.type === 'stairs') {
                destination = 'the stairs';
            } else if (nextNode.type === 'elevator') {
                destination = 'the elevator';
            } else if (nextNode.type === 'hallway') {
                destination = 'the hallway';
            } else {
                if (i === path.length - 2) {
                    destination = 'your destination';
                } else {
                    destination = 'Room ' + path[i + 1];
                }
            }

            let text;

            if (turnDir === 'left' || turnDir === 'right') {
                let label;
                if (currNode.type === 'hallway') {
                    label = path[i];
                } else {
                    label = path[i];
                }

                let fromPart;
                if (currNode.type === 'hallway') {
                    fromPart = 'hallway ' + label;
                } else {
                    fromPart = 'Room ' + label;
                }

                text = 'Turn ' + turnDir + ' from ' + fromPart +
                       ' toward ' + destination + ' (' + formatDistance(nextSegmentDistance) + ')';
            } else {
                let label;
                if (currNode.type === 'hallway') {
                    label = 'along the hallway';
                } else if (currNode.type === 'room') {
                    label = 'past Room ' + path[i];
                } else {
                    label = 'straight';
                }

                text = 'Continue ' + label +
                       ' toward ' + destination + ' (' + formatDistance(nextSegmentDistance) + ')';
            }
            
            instructions.push({
                type: 'navigate',
                text: text,
                floor: currentFloor,
                room: path[i],
                distance: segmentDistance
            });
        }
    }
    
    // Arrival
    const finalRoom = path[path.length - 1];
    let finalLabel;
    if (finalRoom === 'ENTRANCE') {
        finalLabel = 'Main Entrance';
    } else {
        finalLabel = 'Room ' + finalRoom;
    }

    instructions.push({
        type: 'arrive',
        text: 'Arrive at ' + finalLabel,
        floor: buildingGraph[finalRoom].floor,
        room: finalRoom,
        distance: 0
    });
    
    return instructions;
}

// Pathfinding UI 
function findPath() {
    const resultsDiv = document.getElementById('results');

    if (!graphReady || !buildingGraph || Object.keys(buildingGraph).length === 0) {
        resultsDiv.innerHTML = '<div class="error">Map is still loading. Please try again in a moment.</div>';
        return;
    }

    const startRoomRaw = document.getElementById('startRoom').value;
    const destInputRaw = document.getElementById('destRoom').value;

    const startRoom = startRoomRaw.trim().toUpperCase();
    const destInput = destInputRaw.trim().toUpperCase();

    console.log('Start room entered:', startRoom);
    console.log('Destination entered:', destInput);

    if (!startRoom) {
        resultsDiv.innerHTML = '<div class="error">Please enter the room you are currently in.</div>';
        return;
    }

    if (!buildingGraph[startRoom]) {
        resultsDiv.innerHTML =
            '<div class="error">Starting location "' + startRoom +
            '" not found. Please use ENTRANCE or a valid room number.</div>';
        return;
    }

    let path;
    let destRoom;
    let totalDistance = 0;

    // Additional target locations
    if (destInput === 'WASHROOM') {
        const result = findNearestOfType(startRoom, 'washroom');

        if (!result) {
            resultsDiv.innerHTML = '<div class="error">No reachable washroom found from your current location.</div>';
            return;
        }

        destRoom = result.targetId;
        path = result.path;
        totalDistance = result.cost;
    } else if (destInput === 'KITCHEN') {
        const result = findNearestOfType(startRoom, 'kitchen');

        if (!result) {
            resultsDiv.innerHTML = '<div class="error">No reachable kitchen found from your current location.</div>';
            return;
        }

        destRoom = result.targetId;
        path = result.path;
        totalDistance = result.cost;
    } else if (destInput === 'GRADCLUB' || destInput === 'GRAD CLUB') {
        const result = findNearestOfType(startRoom, 'gradclub');

        if (!result) {
            resultsDiv.innerHTML = '<div class="error">No reachable Grad Club found from your current location.</div>';
            return;
        }

        destRoom = result.targetId;
        path = result.path;
        totalDistance = result.cost;
    } else {
        destRoom = destInput;

        if (!destRoom) {
            resultsDiv.innerHTML =
                '<div class="error">Please enter a destination room number or type "WASHROOM", "KITCHEN", or "GRADCLUB".</div>';
            return;
        }

        if (!buildingGraph[destRoom]) {
            resultsDiv.innerHTML =
                '<div class="error">Destination room "' + destRoom +
                '" not found. Please check the room number.</div>';
            return;
        }

        path = astar(startRoom, destRoom);

        if (!path) {
            resultsDiv.innerHTML =
                '<div class="error">No path found between these locations. Please verify the room numbers.</div>';
            return;
        }

        if (path.length > 1) {
            totalDistance = 0;
            for (let i = 1; i < path.length; i++) {
                const prevNode = buildingGraph[path[i - 1]];
                const currNode = buildingGraph[path[i]];
                totalDistance += distance(prevNode, currNode);
            }
        } else {
            totalDistance = 0;
        }
    }

    const instructions = generateInstructions(path);
    displayResults(startRoom, destRoom, path, instructions, totalDistance);
}

// Display results in UI
function displayResults(startRoom, destRoom, path, instructions, totalDistance) {
    const resultsDiv = document.getElementById('results');
    
    const distanceInM = totalDistance;
    const estimatedWalkingTime = distanceInM / 4.5; // in seconds 
    const destNode = buildingGraph[destRoom];

    let destLabel;
    if (destNode && destNode.type === 'washroom') {
        destLabel = 'Nearest Washroom (' + destRoom + ')';
    } else if (destNode && destNode.type === 'kitchen') {
        destLabel = 'Nearest Kitchen (' + destRoom + ')';
    } else if (
        destNode &&
        (destNode.type === 'gradclub' || destNode.type === 'gradClub')
    ) {
        destLabel = 'Grad Club (' + destRoom + ')';
    } else if (destRoom === 'ENTRANCE') {
        destLabel = 'Main Entrance';
    } else {
        destLabel = 'Room ' + destRoom;
    }

    let startLabel;
    if (startRoom === 'ENTRANCE') {
        startLabel = 'Main Entrance';
    } else {
        startLabel = 'Room ' + startRoom;
    }
    
    let html = ''
        + '<div class="path-info">'
        + '  <h3>🎯 Path Found!</h3>'
        + '  <p><strong>From:</strong> ' + startLabel
        + '     <span class="floor-indicator">' + getFloorName(buildingGraph[startRoom].floor) + '</span></p>'
        + '  <p><strong>To:</strong> ' + destLabel
        + '     <span class="floor-indicator">' + getFloorName(buildingGraph[destRoom].floor) + '</span></p>'
        + '  <p><strong>Total Distance:</strong> <span class="distance-badge">' + formatDistance(distanceInM) + '</span></p>'
        + '  <p><strong>Estimated Time:</strong> <span class="distance-badge">' + Math.ceil(estimatedWalkingTime / 60) + ' minutes</span></p>'
        + '  <p><strong>Total Steps:</strong> ' + instructions.length + ' directions</p>'
        + '</div>'
        + '<h3 style="color: #4a148c; margin-bottom: 15px;">📍 Turn-by-Turn Directions</h3>'
        + '<ul class="instructions">';

    instructions.forEach(function(instruction, index) {
        let icon;
        if (instruction.type === 'start') {
            icon = '🚀';
        } else if (instruction.type === 'stairs') {
            icon = '🪜';
        } else if (instruction.type === 'elevator') {
            icon = '🛗';
        } else if (instruction.type === 'arrive') {
            icon = '🎯';
        } else {
            icon = '➡️';
        }

        html += ''
            + '<li>'
            + '  <div class="step-number">' + (index + 1) + '</div>'
            + '  <div>'
            + '    <strong>' + icon + ' ' + instruction.text + '</strong>'
            + '    <br><span style="color: #666; font-size: 0.9em;">' + getFloorName(instruction.floor) + '</span>'
            + '  </div>'
            + '</li>';
    });
    
    html += '</ul>';
    resultsDiv.innerHTML = html;
}


// Event listeners
document.addEventListener('DOMContentLoaded', function() {
    const destInput = document.getElementById('destRoom');
    const startInput = document.getElementById('startRoom');

    destInput.addEventListener('keypress', function(e) {
        if (e.key === 'Enter') {
            findPath();
        }
    });
    
    startInput.addEventListener('keypress', function(e) {
        if (e.key === 'Enter') {
            findPath();
        }
    });
});
