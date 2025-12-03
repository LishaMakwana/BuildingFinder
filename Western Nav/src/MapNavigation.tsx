import { useState, useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useJsApiLoader, GoogleMap, DirectionsService, DirectionsRenderer } from '@react-google-maps/api';
import { Navigation, ArrowLeft, Building2 } from "lucide-react";

// --- CONFIGURATION ---
const GOOGLE_MAPS_API_KEY = "AIzaSyA-8c035jJu4whDTfkefhxoVjml7A-DLFs"; // <--- PASTE KEY HERE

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

    const [userLocation, setUserLocation] = useState<{lat: number, lng: number} | null>(null);
    const [directionsResponse, setDirectionsResponse] = useState<google.maps.DirectionsResult | null>(null);

    const { isLoaded } = useJsApiLoader({
        id: 'google-map-script',
        googleMapsApiKey: GOOGLE_MAPS_API_KEY,
        libraries: ["places"]
    });

    useEffect(() => {
        if (!targetBuilding) {
            navigate("/");
            return;
        }

        if (navigator.geolocation) {
            const watchId = navigator.geolocation.watchPosition(
                (position) => {
                    setUserLocation({
                        lat: position.coords.latitude,
                        lng: position.coords.longitude
                    });
                },
                (error) => console.error("GPS Error:", error),
                { enableHighAccuracy: true }
            );
            return () => navigator.geolocation.clearWatch(watchId);
        }
    }, [targetBuilding, navigate]);

    const directionsCallback = (
        response: google.maps.DirectionsResult | null,
        status: google.maps.DirectionsStatus
    ) => {
        if (response !== null && status === 'OK') {
            setDirectionsResponse(response);
        }
    };

    // --- YOUR NEW FUNCTION ---
    function startNavigation() {
        // This function handles the "Enter Building" action
        // For now, we just confirm arrival instead of navigating to a new screen
        if (targetBuilding) {
            alert(`You have arrived at ${targetBuilding.name}.`);
        }
    }

    return (
        <div className="app-container">
            <div className="map-screen-wrapper">

                {/* Floating Header */}
                <div className="map-overlay-header">
                    <button className="map-back-button" onClick={() => navigate("/")}>
                        <ArrowLeft size={24} />
                    </button>
                    <div className="map-status-card">
                        <p className="status-label">Navigating to</p>
                        <h3 className="status-dest">{targetBuilding?.name}</h3>
                    </div>
                </div>

                {/* Google Map Area */}
                <div style={{ flex: 1, position: 'relative' }}>
                    {isLoaded && userLocation && targetBuilding ? (
                        <GoogleMap
                            mapContainerStyle={mapContainerStyle}
                            center={userLocation}
                            zoom={18} // Zoomed in closer for arrival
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
                                    onLoad={() => console.log('DirectionsService loaded')}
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
                            <p>Locating Satellites...</p>
                        </div>
                    )}
                </div>

                {/* Floating Footer Action */}
                <div className="map-footer">
                    <button
                        className="arrived-button"
                        onClick={startNavigation} // <--- Connected here
                    >
                        <Building2 size={20} />
                        <span>Enter Building (Indoor Nav)</span>
                    </button>
                </div>

            </div>
        </div>
    );
}