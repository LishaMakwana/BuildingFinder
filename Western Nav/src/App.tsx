import './App.css';
import { useState, useEffect, useRef } from "react";
// Lucide icons are generic components and will be kept
import { Search, MapPin, Menu, User, Building2, ChevronRight, Navigation, Clock, X } from "lucide-react";

interface Building {
    name: string;
    code: string;
    description: string;
}

const buildings: Building[] = [
    { name: "Spencer Engineering Building", code: "SEB", description: "Engineering Programs and Labs" },
    { name: "Middlesex College", code: "MC", description: "Computer Science and Math Programs" },
    { name: "University Community Centre", code: "UCC", description: "Student Services and Activities" },
];

export default function App() {
    const [searchQuery, setSearchQuery] = useState("");
    const [showNavigation, setShowNavigation] = useState(false);
    const [destination, setDestination] = useState("");
    const [showSuggestions, setShowSuggestions] = useState(false);
    const [filteredSuggestions, setFilteredSuggestions] = useState<Building[]>([]);
    const wrapperRef = useRef<HTMLDivElement>(null);

    // --- LOGIC REMAINS UNCHANGED ---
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

    useEffect(() => {
        function handleClickOutside(event: MouseEvent) {
            if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
                setShowSuggestions(false);
            }
        }
        document.addEventListener("mousedown", handleClickOutside);
        return () => document.removeEventListener("mousedown", handleClickOutside);
    }, []);

    const handleSearch = () => {
        if (searchQuery.trim()) {
            setDestination(searchQuery);
            setShowNavigation(true);
            setShowSuggestions(false);
        }
    };

    const handleKeyPress = (e: React.KeyboardEvent) => {
        if (e.key === 'Enter') {
            handleSearch();
        }
    };

    const handleSuggestionClick = (suggestion: Building) => {
        setSearchQuery(suggestion.name);
        setDestination(suggestion.name);
        setShowNavigation(true);
        setShowSuggestions(false);
    };

    const handleBuildingClick = (building: Building) => {
        setDestination(building.name);
        setShowNavigation(true);
        setSearchQuery("");
    };

    const handleCloseNavigation = () => {
        setShowNavigation(false);
        setSearchQuery("");
    };
    // --- END LOGIC ---

    function startNavigation() {

    }

    return (
        <div className="app-container">
            {/* App Header */}
            <header className="app-header">
                <div className="header-brand">
                    <MapPin className="icon-map-pin" />
                    <span>Western Navigator</span>
                </div>
                <div className="header-actions">
                    <button className="icon-button">
                        <User className="icon-user" />
                    </button>
                    <button className="icon-button">
                        <Menu className="icon-menu" />
                    </button>
                </div>
            </header>

            {/* App Content - Scrollable */}
            <main className="main-content">
                {/* Search Section */}
                <div className="search-section-header">
                    <h2 className="search-title">Find Your Destination</h2>
                    <p className="search-subtitle">
                        Search for buildings and rooms on campus
                    </p>

                    {/* Search Bar */}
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
                                            <div
                                                key={index}
                                                onClick={() => handleSuggestionClick(suggestion)}
                                                className="suggestion-item"
                                            >
                                                <div>
                                                    <p className="suggestion-name">{suggestion.name}</p>
                                                    <p className="suggestion-code">{suggestion.code}</p>
                                                </div>
                                                <Search className="suggestion-icon" />
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                            <button
                                onClick={handleSearch}
                                className="search-go-button"
                            >
                                Go
                            </button>
                        </div>
                    </div>
                </div>

                {/* Navigation Result */}
                {showNavigation && (
                    <div className="navigation-section">
                        <div className="navigation-card">
                            <div className="navigation-header">
                                <div className="navigation-info">
                                    <div className="navigation-icon-bg">
                                        <Navigation className="navigation-icon" />
                                    </div>
                                    <div>
                                        <p className="navigation-label">Navigating to</p>
                                        <p className="navigation-destination">{destination}</p>
                                    </div>
                                </div>
                                <button
                                    onClick={handleCloseNavigation}
                                    className="navigation-close-button"
                                >
                                    <X className="icon-close" />
                                </button>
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
                                        <p className="detail-value">5-8 minutes</p>
                                    </div>
                                </div>

                                <div className="detail-summary">
                                    <p className="detail-summary-text">
                                        AI-guided route with turn-by-turn directions, considering accessibility and campus conditions.
                                    </p>
                                </div>

                                <button className="start-navigation-button"
                                        onClick = {startNavigation}>

                                    Start Navigation
                                </button>
                            </div>
                        </div>
                    </div>
                )}

                {/* Building Grid */}
                <div className="quick-access-section">
                    <div className="quick-access-content">
                        <h3 className="quick-access-title">Quick Access</h3>
                        <div className="building-list">
                            {buildings.map((building, index) => (
                                <div
                                    key={index}
                                    onClick={() => handleBuildingClick(building)}
                                    className="building-card"
                                >
                                    <div className="building-card-content">
                                        <div className="building-icon-bg">
                                            <Building2 className="building-icon" />
                                        </div>
                                        <div className="building-info">
                                            <h4 className="building-name">
                                                {building.name}
                                            </h4>
                                            <div className="building-details">
                                                <p className="building-code-text">
                                                    {building.code}
                                                </p>
                                                <span className="bullet-separator">•</span>
                                                <p className="building-description-text">
                                                    {building.description}
                                                </p>
                                            </div>
                                        </div>
                                        <ChevronRight className="building-arrow-icon" />
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>

                {/* Help Section */}
                <div className="help-section">
                    <div className="help-card">
                        <p className="help-text">
                            Need help? Call Campus Security at 519-661-3300
                        </p>
                    </div>
                </div>
            </main>
        </div>
    );
}