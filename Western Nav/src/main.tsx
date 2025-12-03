import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter, Routes, Route } from "react-router-dom";
import './index.css';

// Import your two screens
import App from './App';
import MapNavigation from './MapNavigation';

const root = ReactDOM.createRoot(
    document.getElementById('root') as HTMLElement
);

root.render(
    <React.StrictMode>
        <BrowserRouter>
            <Routes>
                {/* Route 1: The Dashboard (Your App.tsx) */}
                <Route path="/" element={<App />} />

                {/* Route 2: The Map Screen */}
                <Route path="/navigate" element={<MapNavigation />} />
            </Routes>
        </BrowserRouter>
    </React.StrictMode>
);