import { useState, useEffect, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useJsApiLoader, GoogleMap, DirectionsService, DirectionsRenderer } from '@react-google-maps/api';
import { Navigation, ArrowLeft, Building2, Clock, MapPin } from "lucide-react";

// --- CONFIGURATION ---
const GOOGLE_MAPS_API_KEY = "AIzaSyA-8c035jJu4whDTfkefhxoVjml7A-DLFs";

// We add "geometry" to perform distance calculations for the auto-refresh logic
const libraries: ("places" | "geometry")[] = ["places", "geometry"];

const mapOptions = {
    disableDefaultUI: true,
    zoomControl: false,
    clickableIcons: false,
};

const mapContainerStyle = {
    width: '100%',
    height: '100%',
    borderRadius: '0'
};

export default function MapNavigation() {
    const navigate = useNavigate();
    const location = useLocation();

    // Retrieve data passed from Dashboard
    const targetBuilding = location.state?.targetBuilding;

    // State
    const [userLocation, setUserLocation] = useState<{lat: number, lng: number} | null>(null);
    const [directionsResponse, setDirectionsResponse] = useState<google.maps.DirectionsResult | null>(null);

    // Route Stats (Time & Distance)
    const [routeStats, setRouteStats] = useState<{ distance: string, duration: string } | null>(null);

    // Track the last location we fetched directions from to avoid spamming the API
    const lastFetchLocation = useRef<{lat: number, lng: number} | null>(null);

    const { isLoaded, loadError } = useJsApiLoader({
        id: 'google-map-script',
        googleMapsApiKey: GOOGLE_MAPS_API_KEY,
        libraries: libraries
    });

    useEffect(() => {
        if (!targetBuilding) {
            navigate("/");
            return;
        }

        if (navigator.geolocation) {
            const watchId = navigator.geolocation.watchPosition(
                (position) => {
                    const newPos = {
                        lat: position.coords.latitude,
                        lng: position.coords.longitude
                    };
                    setUserLocation(newPos);

                    // --- LIVE RE-ROUTING LOGIC ---
                    if (window.google && lastFetchLocation.current) {
                        const distance = window.google.maps.geometry.spherical.computeDistanceBetween(
                            newPos,
                            lastFetchLocation.current
                        );

                        if (distance > 30) {
                            setDirectionsResponse(null);
                        }
                    }
                },
                (error) => console.error("GPS Error:", error),
                { enableHighAccuracy: true }
            );
            return () => navigator.geolocation.clearWatch(watchId);
        } else {
            alert("Geolocation is not supported by this browser.");
        }
    }, [targetBuilding, navigate]);

    const directionsCallback = (
        response: google.maps.DirectionsResult | null,
        status: google.maps.DirectionsStatus
    ) => {
        if (response !== null && status === 'OK') {
            setDirectionsResponse(response);

            // Extract Time and Distance
            const leg = response.routes[0].legs[0];
            setRouteStats({
                distance: leg.distance?.text || "",
                duration: leg.duration?.text || ""
            });

            if (userLocation) {
                lastFetchLocation.current = userLocation;
            }
        } else {
            if (status !== 'OK' && status !== 'OVER_QUERY_LIMIT') {
                console.error("Directions error:", status);
            }
        }
    };

    function handleEnterBuilding() {
        alert("You have arrived at " + targetBuilding?.name + ". Switching to indoor navigation...");
        // --- KEY CHANGE: Navigate to Indoor Screen ---
        navigate("/indoor", { state: { building: targetBuilding } });
    }

    if (loadError) return <div className="loading-screen"><p>Error loading Maps</p></div>;

    return (
        <div className="app-container">
            <div className="map-screen-wrapper">

                {/* Header */}
                <div className="map-overlay-header">
                    <button className="map-back-button" onClick={() => navigate("/")}>
                        <ArrowLeft size={24} />
                    </button>
                    <div className="map-status-card">
                        <p className="status-label">Navigating to</p>
                        <h3 className="status-dest">{targetBuilding?.name}</h3>
                    </div>
                </div>

                {/* Map */}
                <div style={{ flex: 1, position: 'relative' }}>
                    {isLoaded && userLocation && targetBuilding ? (
                        <GoogleMap
                            mapContainerStyle={mapContainerStyle}
                            center={userLocation}
                            zoom={18}
                            options={mapOptions}
                        >
                            {!directionsResponse && (
                                <DirectionsService
                                    options={{
                                        destination: targetBuilding.location,
                                        origin: userLocation,
                                        travelMode: google.maps.TravelMode.WALKING,
                                    }}
                                    callback={directionsCallback}
                                />
                            )}

                            {directionsResponse && (
                                <DirectionsRenderer
                                    options={{
                                        directions: directionsResponse,
                                        suppressMarkers: false,
                                        polylineOptions: {
                                            strokeColor: "#5f249f",
                                            strokeWeight: 6,
                                            strokeOpacity: 0.8
                                        }
                                    }}
                                />
                            )}
                        </GoogleMap>
                    ) : (
                        <div className="loading-screen">
                            <Navigation className="loading-spinner" />
                            <p>Acquiring GPS Signal...</p>
                        </div>
                    )}
                </div>

                {/* Footer Controls */}
                <div className="map-footer">
                    {routeStats && (
                        <div className="route-stats-container">
                            <div className="route-stat-item">
                                <Clock size={16} className="stat-icon" />
                                <span className="stat-value">{routeStats.duration}</span>
                            </div>
                            <div className="stat-divider"></div>
                            <div className="route-stat-item">
                                <MapPin size={16} className="stat-icon" />
                                <span className="stat-value">{routeStats.distance}</span>
                            </div>
                        </div>
                    )}

                    <button
                        className="arrived-button"
                        onClick={handleEnterBuilding}
                    >
                        <Building2 size={20} />
                        <span>Enter Building (Indoor Nav)</span>
                    </button>
                </div>

            </div>
        </div>
    );
}