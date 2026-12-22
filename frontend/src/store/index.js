import {configureStore,createSlice} from '@reduxjs/toolkit';
import {createApi,fetchBaseQuery} from '@reduxjs/toolkit/query/react';
import {create} from 'zustand';
const auth=createSlice({name:'auth',initialState:{user:null},reducers:{setUser:(s,a)=>{s.user=a.payload;}}});
export const {setUser}=auth.actions;
const csrf=()=>document.cookie.split('; ').find(x=>x.startsWith('cos2_csrf='))?.split('=')[1];
const raw=fetchBaseQuery({baseUrl:'/api',credentials:'same-origin',prepareHeaders:(h)=>{const t=csrf();if(t)h.set('x-csrf-token',decodeURIComponent(t));return h;}});
let refreshing;
const query=async(args,api,extra)=>{
 let result=await raw(args,api,extra);
 if(result.error?.status===401&&csrf()&&!['/auth/login','/auth/refresh','/auth/forgot-password','/auth/reset-password'].includes(args.url)){
  refreshing??=raw({url:'/auth/refresh',method:'POST'},api,extra).finally(()=>refreshing=null);
  const refresh=await refreshing;if(refresh.data){api.dispatch(setUser(refresh.data));result=await raw(args,api,extra);}else api.dispatch(setUser(null));
 }return result;
};
export const apiSlice=createApi({reducerPath:'crmApi',baseQuery:query,endpoints:b=>({get:b.query({query:url=>({url}),keepUnusedDataFor:0}),request:b.mutation({query:args=>args})})});
export const store=configureStore({reducer:{auth:auth.reducer,[apiSlice.reducerPath]:apiSlice.reducer},middleware:g=>g().concat(apiSlice.middleware)});
export const useUI=create(set=>({page:location.hash.slice(1)||'dashboard',mobile:false,setPage:page=>set({page}),setMobile:mobile=>set({mobile})}));
export async function api(url,opts={}){const get=!opts.method||opts.method==='GET';const request=store.dispatch(get?apiSlice.endpoints.get.initiate(url,{forceRefetch:true}):apiSlice.endpoints.request.initiate({url,...opts}));try{return await request.unwrap();}catch(e){throw Object.assign(new Error(e.data?.error||e.error||'Request failed'),{status:e.status});}finally{if(get)request.unsubscribe();else request.reset();}}
