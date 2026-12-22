import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
export default defineConfig({plugins:[react(),tailwindcss()],build:{rollupOptions:{output:{manualChunks(id){if(id.includes('node_modules')){if(id.includes('recharts')||id.includes('d3-'))return 'charts';if(id.includes('react')||id.includes('redux')||id.includes('zustand'))return 'react-vendor';}}}}},server:{host:'127.0.0.1',port:5174,strictPort:true,proxy:{'/api':{target:'http://127.0.0.1:4001',changeOrigin:false}}}});
