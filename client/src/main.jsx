import { createRoot } from 'react-dom/client';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import Shop from './Shop';
import Admin from './Admin';
import './styles.css';
createRoot(document.getElementById('root')).render(<BrowserRouter><Routes><Route path="/" element={<Shop />} /><Route path="/admin/*" element={<Admin />} /></Routes></BrowserRouter>);
