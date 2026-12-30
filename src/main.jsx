import React from 'react';
import {createRoot} from 'react-dom/client';
import {setLicenseKey} from '@mescius/wijmo';
import '@mescius/wijmo.cultures/wijmo.culture.ko';
import '@mescius/wijmo.styles/wijmo.css';
import './styles.css';
import App from './App';
if(import.meta.env.VITE_WIJMO_LICENSE_KEY)setLicenseKey(import.meta.env.VITE_WIJMO_LICENSE_KEY);-
createRoot(document.getElementById('root')).render(<App/>);
