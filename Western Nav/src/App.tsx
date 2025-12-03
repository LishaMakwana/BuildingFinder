import './App.css';
import { useState, useEffect, useRef } from "react";
import { Routes, Route, useNavigate } from "react-router-dom";
import { Search, MapPin, Menu, User, Building2, ChevronRight, Navigation, Clock, X } from "lucide-react";
// Import Google Maps loader to calculate time on dashboard
import { useJsApiLoader } from '@react-google-maps/api';

import MapNavigation from "./MapNavigation";
import IndoorNavigation from "./IndoorNavigation";

// --- CONFIGURATION ---
const GOOGLE_MAPS_API_KEY = "AIzaSyA-8c035jJu4whDTfkefhxoVjml7A-DLFs";
// MUST match MapNavigation libraries to prevent reloading errors
const libraries: ("places" | "geometry")[] = ["places", "geometry"];

// --- DATA TYPES ---
interface Building {
    name: string;
    code: string;
    description: string;
    location: { lat: number; lng: number };
}

// --- MOCK DATA ---
const buildings: Building[] = [
    { name: "Spencer Engineering Building", code: "SEB", description: "Engineering programs and labs", location: { lat: 43.00562, lng: -81.27603 } },
    { name: "Middlesex College", code: "MC", description: "Social Science departments", location: { lat: 43.00943, lng: -81.27033 } },
    { name: "Natural Sciences Centre", code: "NATSCI", description: "Labs and science classrooms", location: { lat: 43.01042, lng: -81.27293 } },
];

// --- DASHBOARD COMPONENT ---
function Dashboard() {
    const navigate = useNavigate();

    // State
    const [searchQuery, setSearchQuery] = useState<string>("");
    const [showNavigation, setShowNavigation] = useState<boolean>(false);
    const [destination, setDestination] = useState<Building | null>(null);
    const [showSuggestions, setShowSuggestions] = useState<boolean>(false);
    const [filteredSuggestions, setFilteredSuggestions] = useState<Building[]>([]);

    // New State for Dynamic Walking Time
    const [walkingTime, setWalkingTime] = useState<string>("Calculating...");

    const wrapperRef = useRef<HTMLDivElement>(null);

    // Load API for calculations
    const { isLoaded } = useJsApiLoader({
        id: 'google-map-script',
        googleMapsApiKey: GOOGLE_MAPS_API_KEY,
        libraries: libraries
    });

    // Filter Logic
    useEffect(() => {
        if (searchQuery.trim().length > 0) {
            const filtered = buildings.filter((item) => {
                const searchLower = searchQuery.toLowerCase();
                return (
                    item.name.toLowerCase().includes(searchLower) ||
                    item.code.toLowerCase().includes(searchLower)
                );
            });
            setFilteredSuggestions(filtered);
            setShowSuggestions(filtered.length > 0);
        } else {
            setShowSuggestions(false);
            setFilteredSuggestions([]);
        }
    }, [searchQuery]);

    // Click Outside to close suggestions
    useEffect(() => {
        function handleClickOutside(event: MouseEvent) {
            if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
                setShowSuggestions(false);
            }
        }
        document.addEventListener("mousedown", handleClickOutside);
        return () => document.removeEventListener("mousedown", handleClickOutside);
    }, []);

    // --- DYNAMIC TIME CALCULATION LOGIC ---
    useEffect(() => {
        if (destination && isLoaded && showNavigation) {
            setWalkingTime("Calculating...");

            if (navigator.geolocation) {
                navigator.geolocation.getCurrentPosition(
                    (position) => {
                        const origin = {
                            lat: position.coords.latitude,
                            lng: position.coords.longitude
                        };

                        // Use Google's DistanceMatrixService for accurate walk times
                        const service = new window.google.maps.DistanceMatrixService();
                        service.getDistanceMatrix(
                            {
                                origins: [origin],
                                destinations: [destination.location],
                                travelMode: window.google.maps.TravelMode.WALKING,
                            },
                            (response, status) => {
                                if (status === 'OK' && response && response.rows[0].elements[0].status === 'OK') {
                                    setWalkingTime(response.rows[0].elements[0].duration.text);
                                } else {
                                    setWalkingTime("Unavailable");
                                }
                            }
                        );
                    },
                    (error) => {
                        console.error("GPS Error", error);
                        setWalkingTime("GPS Error");
                    }
                );
            } else {
                setWalkingTime("Loc disabled");
            }
        }
    }, [destination, isLoaded, showNavigation]);

    const handleSearch = () => {
        if (searchQuery.trim()) {
            const target = buildings.find(b => b.name.toLowerCase() === searchQuery.toLowerCase());
            if (target) {
                setDestination(target);
                setShowNavigation(true);
                setShowSuggestions(false);
            }
        }
    };

    const handleKeyPress = (e: React.KeyboardEvent) => {
        if (e.key === 'Enter') handleSearch();
    };

    const handleSuggestionClick = (suggestion: Building) => {
        setSearchQuery(suggestion.name);
        setDestination(suggestion);
        setShowNavigation(true);
        setShowSuggestions(false);
    };

    const handleBuildingClick = (building: Building) => {
        setDestination(building);
        setShowNavigation(true);
        setSearchQuery("");
    };

    const handleCloseNavigation = () => {
        setShowNavigation(false);
        setSearchQuery("");
    };

    // --- NAVIGATION TRIGGER ---
    function startNavigation() {
        if (destination) {
            navigate("/navigate", { state: { targetBuilding: destination } });
        }
    }

    return (
        <div className="app-container">
            <header className="app-header">
                <div className="header-brand">
                    <MapPin className="icon-map-pin" />
                    <span>Western Navigator</span>
                </div>
                <div className="header-actions">
                    <button className="icon-button"><User size={24} /></button>
                    <button className="icon-button"><Menu size={24} /></button>
                </div>
            </header>

            <main className="main-content">
                <div className="search-section-header">
                    <h2 className="search-title">Find Your Destination</h2>
                    <p className="search-subtitle">Search for buildings and rooms on campus</p>

                    <div className="search-bar-wrapper">
                        <div className="search-input-group">
                            <div ref={wrapperRef} className="search-input-container">
                                <Search className="search-icon-inside" />
                                <input
                                    type="text"
                                    placeholder="Search buildings..."
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                    onKeyPress={handleKeyPress}
                                    className="search-input"
                                />
                                {showSuggestions && filteredSuggestions.length > 0 && (
                                    <div className="suggestions-dropdown">
                                        {filteredSuggestions.map((suggestion, index) => (
                                            <div key={index} onClick={() => handleSuggestionClick(suggestion)} className="suggestion-item">
                                                <div>
                                                    <p className="suggestion-name">{suggestion.name}</p>
                                                    <p className="suggestion-code">{suggestion.code}</p>
                                                </div>
                                                <Search size={16} className="suggestion-icon" />
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                            <button onClick={handleSearch} className="search-go-button">Go</button>
                        </div>
                    </div>
                </div>

                {showNavigation && destination && (
                    <div className="navigation-section">
                        <div className="navigation-card">
                            <div className="navigation-header">
                                <div className="navigation-info">
                                    <div className="navigation-icon-bg"><Navigation className="navigation-icon" /></div>
                                    <div>
                                        <p className="navigation-label">Navigating to</p>
                                        <p className="navigation-destination">{destination.name}</p>
                                    </div>
                                </div>
                                <button onClick={handleCloseNavigation} className="navigation-close-button"><X size={20} /></button>
                            </div>
                            <div className="navigation-details">
                                <div className="detail-item">
                                    <MapPin className="detail-icon" />
                                    <div className="detail-text-area">
                                        <p className="detail-label">From</p>
                                        <p className="detail-value">Current Location</p>
                                    </div>
                                </div>
                                <div className="detail-item">
                                    <Clock className="detail-icon" />
                                    <div className="detail-text-area">
                                        <p className="detail-label">Walking time</p>
                                        <p className="detail-value">{walkingTime}</p>
                                    </div>
                                </div>
                                <button className="start-navigation-button" onClick={startNavigation}>
                                    Start Navigation
                                </button>
                            </div>
                        </div>
                    </div>
                )}

                <div className="quick-access-section">
                    <div className="quick-access-content">
                        <h3 className="quick-access-title">Quick Access</h3>
                        <div className="building-list">
                            {buildings.map((building, index) => (
                                <div key={index} onClick={() => handleBuildingClick(building)} className="building-card">
                                    <div className="building-card-content">
                                        <div className="building-icon-bg"><Building2 className="building-icon" /></div>
                                        <div className="building-info">
                                            <h4 className="building-name">{building.name}</h4>
                                            <div className="building-details">
                                                <p className="building-code-text">{building.code}</p>
                                                <span className="bullet-separator">•</span>
                                                <p className="building-description-text">{building.description}</p>
                                            </div>
                                        </div>
                                        <ChevronRight className="building-arrow-icon" />
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            </main>
        </div>
    );
}

// --- MAIN ROUTER ---
export default function App() {
    return (
        <Routes>
            {/* Route 1: Dashboard */}
            <Route path="/" element={<Dashboard />} />

            {/* Route 2: Map Screen */}
            <Route path="/navigate" element={<MapNavigation />} />

            {/* Route 3: Indoor Screen */}
            <Route path="/indoor" element={<IndoorNavigation />} />
        </Routes>
    );
}