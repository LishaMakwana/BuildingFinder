import { useLocation, useNavigate } from "react-router-dom";
import { ArrowLeft, MapPin } from "lucide-react";

export default function IndoorNavigation() {
    const location = useLocation();
    const navigate = useNavigate();

    // Retrieve the building passed from the Map screen
    const building = location.state?.building;

    return (
        <div className="app-container">
            <header className="app-header">
                <div className="header-brand">
                    <button
                        onClick={() => navigate("/")}
                        style={{ background: 'none', border: 'none', color: 'white', cursor: 'pointer', display: 'flex', alignItems: 'center' }}
                    >
                        <ArrowLeft style={{ marginRight: '0.5rem' }} />
                        <span>Indoor Nav</span>
                    </button>
                </div>
            </header>

            <main className="main-content" style={{ padding: '2rem', textAlign: 'center' }}>
                <div style={{
                    backgroundColor: 'white',
                    padding: '2rem',
                    borderRadius: '1rem',
                    boxShadow: '0 4px 6px rgba(0,0,0,0.1)'
                }}>
                    <div style={{
                        backgroundColor: '#f3f4f6',
                        width: '60px',
                        height: '60px',
                        borderRadius: '50%',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        margin: '0 auto 1rem auto'
                    }}>
                        <MapPin size={32} color="#5f249f" />
                    </div>

                    <h2 style={{ color: '#1f2937', marginBottom: '0.5rem' }}>
                        {building?.name || "Building"}
                    </h2>
                    <p style={{ color: '#6b7280', marginBottom: '2rem' }}>
                        {building?.code}
                    </p>

                    <div style={{
                        border: '2px dashed #e5e7eb',
                        borderRadius: '0.5rem',
                        padding: '3rem 1rem',
                        color: '#9ca3af'
                    }}>
                        <p>Indoor Mapping Algorithm Placeholder</p>
                        <small>(Canvas/Grid implementation goes here)</small>
                    </div>
                </div>
            </main>
        </div>
    );
}