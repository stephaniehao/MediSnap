import React, { useState, useEffect, useRef } from 'react';
import { View, Text, ScrollView, TextInput, TouchableOpacity, Image, Alert, ActivityIndicator, Modal, FlatList, StyleSheet, StatusBar, SafeAreaView, KeyboardAvoidingView, Platform, SectionList } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import AsyncStorage from '@react-native-async-storage/async-storage';

const BASE_URL = 'https://slangily-unmomentous-fredricka.ngrok-free.dev';

const darkTheme = { bg:'#0f1923',bgCard:'#1a2736',bgInput:'#243447',text:'#e8edf2',textSecondary:'#8899aa',textMuted:'#5a6a7a',accent:'#4a9eff',border:'rgba(255,255,255,0.08)',danger:'#ff6b6b',success:'#4ecdc4' };
const lightTheme = { bg:'#f0f4f8',bgCard:'#ffffff',bgInput:'#e8eef4',text:'#1a2736',textSecondary:'#5a6a7a',textMuted:'#8899aa',accent:'#2d7dd2',border:'rgba(0,0,0,0.08)',danger:'#ff6b6b',success:'#4ecdc4' };

// ── 15 種藥品資料庫（寫死）──
const DRUG_DATABASE = [
  { brand:'Aspirin', chinese:'阿斯匹靈', dosage:'100mg', category:'預防血栓', color:'#FFB020', icon:'💛' },
  { brand:'Concor', chinese:'康肯', dosage:'5mg / 10mg', category:'降血壓', color:'#4A9EFF', icon:'💙' },
  { brand:'Eliquis', chinese:'艾必克凝', dosage:'2.5mg', category:'抗凝血', color:'#FF6B6B', icon:'❤️' },
  { brand:'Esidrex', chinese:'艾思瑞', dosage:'25mg', category:'利尿劑', color:'#4ECDC4', icon:'💚' },
  { brand:'Eveness', chinese:'脈優', dosage:'10mg', category:'降血壓', color:'#4A9EFF', icon:'💙' },
  { brand:'Fixuric', chinese:'福避痛', dosage:'40mg', category:'降尿酸', color:'#B07AFF', icon:'💜' },
  { brand:'Fusix', chinese:'服利血', dosage:'40mg', category:'利尿劑', color:'#4ECDC4', icon:'💚' },
  { brand:'Glucophage XR', chinese:'庫魯化', dosage:'500mg', category:'降血糖', color:'#FF6B6B', icon:'❤️' },
  { brand:'Lamictal', chinese:'樂命達', dosage:'50mg', category:'抗癲癇', color:'#FFB020', icon:'💛' },
  { brand:'Natrilix SR', chinese:'鈉催離', dosage:'1.5mg', category:'利尿劑', color:'#4ECDC4', icon:'💚' },
  { brand:'Panadol', chinese:'普拿疼', dosage:'500mg', category:'止痛退燒', color:'#FFB020', icon:'💛' },
  { brand:'Physiotens', chinese:'飛速停', dosage:'0.2mg', category:'降血壓', color:'#4A9EFF', icon:'💙' },
  { brand:'Plavix', chinese:'保栓通', dosage:'75mg', category:'抗血小板', color:'#FF6B6B', icon:'❤️' },
  { brand:'Sorbitrate', chinese:'硝化甘油', dosage:'5mg', category:'心絞痛', color:'#FF6B6B', icon:'❤️' },
  { brand:'Xyzal', chinese:'驅異樂', dosage:'5mg', category:'抗過敏', color:'#B07AFF', icon:'💜' },
  { brand:'Zyloric', chinese:'乳利', dosage:'100mg', category:'降尿酸', color:'#B07AFF', icon:'💜' },
];

// 按首字母分組
const getDrugSections = (drugs) => {
  const grouped = {};
  drugs.forEach(drug => {
    const letter = drug.brand[0].toUpperCase();
    if (!grouped[letter]) grouped[letter] = [];
    grouped[letter].push(drug);
  });
  return Object.keys(grouped).sort().map(letter => ({
    title: letter,
    count: grouped[letter].length,
    data: grouped[letter],
  }));
};

export default function App() {
  const [isDark,setIsDark]=useState(true);
  const [page,setPage]=useState('home');
  const [isLoading,setIsLoading]=useState(false);
  const [selectedImage,setSelectedImage]=useState(null);
  const [analyzeResult,setAnalyzeResult]=useState(null);
  const [chatMessages,setChatMessages]=useState([]);
  const [chatInput,setChatInput]=useState('');
  const [isChatLoading,setIsChatLoading]=useState(false);
  const [currentDrugName,setCurrentDrugName]=useState('');
  const [isFollowup,setIsFollowup]=useState(false);
  const [entryMode,setEntryMode]=useState('');
  const [history,setHistory]=useState([]);
  const [drugNameInput,setDrugNameInput]=useState('');
  const [searchResults,setSearchResults]=useState([]);
  const [showPicker,setShowPicker]=useState(false);
  const [drugSearch,setDrugSearch]=useState('');
  const scrollRef=useRef(null);
  const t=isDark?darkTheme:lightTheme;

  useEffect(()=>{loadHistory();},[]);
  useEffect(()=>{if(scrollRef.current&&chatMessages.length>0)setTimeout(()=>scrollRef.current?.scrollToEnd?.({animated:true}),200);},[chatMessages,isChatLoading]);

  const loadHistory=async()=>{try{const d=await AsyncStorage.getItem('medisnap_history');if(d)setHistory(JSON.parse(d));}catch(e){}};
  const saveToHistory=async(name)=>{if(!name||name==='無法辨識')return;const h=[{name,time:new Date().toLocaleString('zh-TW')},...history].slice(0,20);setHistory(h);await AsyncStorage.setItem('medisnap_history',JSON.stringify(h));};
  const clearHistory=async()=>{setHistory([]);await AsyncStorage.removeItem('medisnap_history');};

  const goHome=()=>{setPage('home');setSelectedImage(null);setAnalyzeResult(null);setChatMessages([]);setChatInput('');setCurrentDrugName('');setIsFollowup(false);setEntryMode('');setDrugSearch('');};

  const takePhoto=async()=>{const{status}=await ImagePicker.requestCameraPermissionsAsync();if(status!=='granted'){Alert.alert('需要相機權限');return;}const r=await ImagePicker.launchCameraAsync({quality:0.8});if(!r.canceled&&r.assets[0])handleImage(r.assets[0]);};
  const pickImage=async()=>{const{status}=await ImagePicker.requestMediaLibraryPermissionsAsync();if(status!=='granted'){Alert.alert('需要相簿權限');return;}const r=await ImagePicker.launchImageLibraryAsync({quality:0.8});if(!r.canceled&&r.assets[0])handleImage(r.assets[0]);};

  const handleImage=async(asset)=>{setSelectedImage(asset.uri);setEntryMode('scan');setIsLoading(true);const fd=new FormData();fd.append('image',{uri:asset.uri,name:'pill.jpg',type:'image/jpeg'});fd.append('question','這顆藥是什麼？有什麼副作用和注意事項？');try{const resp=await fetch(BASE_URL+'/analyze',{method:'POST',body:fd});const data=await resp.json();setAnalyzeResult(data);setCurrentDrugName(data.drug_name);setIsFollowup(true);saveToHistory(data.drug_name);setPage('result');}catch(e){Alert.alert('連線失敗',e.message);goHome();}finally{setIsLoading(false);}};

  const searchDrug=async(kw)=>{const fd=new FormData();fd.append('keyword',kw);try{const r=await fetch(BASE_URL+'/search',{method:'POST',body:fd});const d=await r.json();return d.results||[];}catch(e){return[];}};

  const consultByName=async()=>{const name=drugNameInput.trim();if(name.length<2){Alert.alert('請輸入至少 2 個字');return;}setDrugNameInput('');setIsLoading(true);const results=await searchDrug(name);setIsLoading(false);if(results.length===0){Alert.alert('找不到藥品','找不到「'+name+'」相關藥品');return;}if(results.length===1){doConsult(results[0].drug_name,results[0].display);return;}setSearchResults(results);setShowPicker(true);};

  const doConsult=async(drugName,displayName)=>{setEntryMode('consult');setCurrentDrugName(drugName);setIsFollowup(false);setChatMessages([{role:'user',content:'查詢藥品：'+displayName,id:Date.now().toString()}]);setPage('result');setIsChatLoading(true);const fd=new FormData();fd.append('drug_name',drugName);fd.append('question','請提供此藥品的適應症、用法用量、常見副作用、禁忌症與交互作用。');fd.append('is_followup','false');try{const resp=await fetch(BASE_URL+'/chat',{method:'POST',body:fd});const data=await resp.json();setCurrentDrugName(data.drug_name);setIsFollowup(true);saveToHistory(data.drug_name);setChatMessages(prev=>[...prev,{role:'assistant',content:data.answer,id:(Date.now()+1).toString()}]);}catch(e){setChatMessages(prev=>[...prev,{role:'assistant',content:'抱歉，回應失敗。',id:(Date.now()+1).toString()}]);}finally{setIsChatLoading(false);}};

  const sendChat=async()=>{const q=chatInput.trim();if(q.length<2||isChatLoading)return;setChatInput('');if(!currentDrugName){setIsChatLoading(true);const results=await searchDrug(q);if(results.length===0){setChatMessages(prev=>[...prev,{role:'assistant',content:'找不到「'+q+'」相關藥品。',id:Date.now().toString()}]);setIsChatLoading(false);return;}if(results.length===1){setIsChatLoading(false);doConsult(results[0].drug_name,results[0].display);return;}setIsChatLoading(false);setChatMessages(prev=>[...prev,{role:'user',content:'查詢：'+q,id:Date.now().toString()}]);setSearchResults(results);setShowPicker(true);return;}setChatMessages(prev=>[...prev,{role:'user',content:q,id:Date.now().toString()}]);setIsChatLoading(true);const fd=new FormData();fd.append('drug_name',currentDrugName);fd.append('question',q);fd.append('is_followup',isFollowup?'true':'false');try{const resp=await fetch(BASE_URL+'/chat',{method:'POST',body:fd});const data=await resp.json();setCurrentDrugName(data.drug_name);setIsFollowup(true);setChatMessages(prev=>[...prev,{role:'assistant',content:data.answer,id:(Date.now()+1).toString()}]);}catch(e){setChatMessages(prev=>[...prev,{role:'assistant',content:'抱歉，回應失敗。',id:(Date.now()+1).toString()}]);}finally{setIsChatLoading(false);}};

  const parseSections=(answer)=>{if(!answer)return[];const parts=answer.split(/【([^】]+)】/);const sections=[];const icons={'適應症':'📋','用法用量':'💊','常見副作用':'⚡','副作用':'⚡','禁忌症':'🚫','警語':'⚠️','藥物交互作用':'🔄','交互作用':'🔄'};for(let i=1;i<parts.length;i+=2){const title=parts[i];const body=(parts[i+1]||'').trim();if(body)sections.push({title,body,icon:icons[title]||'📌',id:'s'+i});}return sections;};
  const parseCitation=(s)=>{try{const items=JSON.parse(s);if(items.length>0)return items[0];}catch(e){}return{};};

  // ── 藥品資料庫搜尋過濾 ──
  const filteredDrugs = drugSearch.trim()
    ? DRUG_DATABASE.filter(d =>
        d.brand.toLowerCase().includes(drugSearch.toLowerCase()) ||
        d.chinese.includes(drugSearch)
      )
    : DRUG_DATABASE;
  const drugSections = getDrugSections(filteredDrugs);

  // ══════════════════════════════════════
  // 藥品資料庫頁面
  // ══════════════════════════════════════
  const renderDrugList = () => (
    <View style={{flex:1}}>
      {/* 搜尋欄 */}
      <View style={{paddingHorizontal:16,paddingTop:8,paddingBottom:12}}>
        <View style={{flexDirection:'row',alignItems:'center',backgroundColor:t.bgInput,borderRadius:16,borderWidth:1,borderColor:t.border,paddingHorizontal:14}}>
          <Text style={{fontSize:16,color:t.textMuted,marginRight:8}}>🔍</Text>
          <TextInput
            style={{flex:1,paddingVertical:12,fontSize:15,color:t.text}}
            placeholder="搜尋藥品 (中/英文)..."
            placeholderTextColor={t.textMuted}
            value={drugSearch}
            onChangeText={setDrugSearch}
          />
          {drugSearch.length > 0 && (
            <TouchableOpacity onPress={()=>setDrugSearch('')}>
              <Text style={{fontSize:16,color:t.textMuted}}>✕</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* 藥品列表 */}
      <SectionList
        sections={drugSections}
        keyExtractor={(item) => item.brand}
        contentContainerStyle={{paddingHorizontal:16,paddingBottom:30}}
        stickySectionHeadersEnabled={false}
        renderSectionHeader={({section}) => (
          <View style={{flexDirection:'row',alignItems:'center',marginTop:16,marginBottom:8}}>
            <View style={{width:32,height:32,borderRadius:10,backgroundColor:t.accent,justifyContent:'center',alignItems:'center'}}>
              <Text style={{fontSize:15,fontWeight:'800',color:'#fff'}}>{section.title}</Text>
            </View>
            <Text style={{fontSize:13,color:t.textMuted,marginLeft:10}}>{section.count} 種</Text>
          </View>
        )}
        renderItem={({item}) => (
          <TouchableOpacity
            style={[st.card,{backgroundColor:t.bgCard,borderColor:t.border,flexDirection:'row',alignItems:'center',gap:12,marginBottom:8}]}
            onPress={()=>doConsult(item.brand,item.brand+' '+item.chinese)}
            activeOpacity={0.7}
          >
            {/* 藥品圖示 */}
            <View style={{width:48,height:48,borderRadius:14,backgroundColor:item.color+'20',justifyContent:'center',alignItems:'center'}}>
              <Text style={{fontSize:24}}>{item.icon}</Text>
            </View>
            {/* 藥品資訊 */}
            <View style={{flex:1}}>
              <Text style={{fontSize:16,fontWeight:'700',color:t.text}}>{item.brand} {item.chinese}</Text>
              <Text style={{fontSize:13,color:t.textSecondary,marginTop:2}}>{item.dosage}</Text>
            </View>
            {/* 分類標籤 */}
            <View style={{backgroundColor:item.color+'20',paddingHorizontal:10,paddingVertical:4,borderRadius:10}}>
              <Text style={{fontSize:12,fontWeight:'700',color:item.color}}>{item.category}</Text>
            </View>
            <Text style={{color:t.textMuted,fontSize:16}}>›</Text>
          </TouchableOpacity>
        )}
        ListEmptyComponent={
          <View style={{alignItems:'center',paddingVertical:40}}>
            <Text style={{fontSize:40,marginBottom:12}}>🔍</Text>
            <Text style={{fontSize:15,color:t.textMuted}}>找不到符合的藥品</Text>
          </View>
        }
      />

      {/* 右側字母索引 */}
      <View style={{position:'absolute',right:2,top:70,bottom:30,justifyContent:'center'}}>
        {['A','C','E','F','G','L','N','P','S','X','Z'].map(letter => (
          <TouchableOpacity key={letter} style={{paddingVertical:1.5,paddingHorizontal:4}}>
            <Text style={{fontSize:10,fontWeight:'700',color:t.accent}}>{letter}</Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );

  const renderHome=()=>(<ScrollView style={{flex:1}} contentContainerStyle={{padding:16,paddingBottom:40}}>
    {selectedImage?(<View style={[st.card,{backgroundColor:t.bgCard,borderColor:t.border}]}><Image source={{uri:selectedImage}} style={{width:'100%',height:180,borderRadius:12}}/><Text style={{color:t.accent,fontWeight:'600',marginTop:10,textAlign:'center'}}>⏳ 辨識中...</Text></View>):(<View style={[st.card,{backgroundColor:t.bgCard,borderColor:t.border,alignItems:'center',paddingVertical:32}]}><Text style={{fontSize:56}}>💊</Text><Text style={{fontSize:17,fontWeight:'700',color:t.text,marginTop:10}}>掃描藥品，獲取完整衛教資訊</Text><Text style={{fontSize:13,color:t.textSecondary,marginTop:4}}>支援 TFDA 仿單資料庫</Text></View>)}
    <View style={{flexDirection:'row',gap:12,marginTop:14}}>
      <TouchableOpacity style={[st.actionBtn,{backgroundColor:t.bgCard,borderColor:t.border,flex:1}]} onPress={takePhoto}><Text style={{fontSize:20,color:t.accent}}>📷</Text><View><Text style={{fontSize:15,fontWeight:'700',color:t.text}}>拍照辨識</Text><Text style={{fontSize:11,color:t.textSecondary}}>使用相機掃描</Text></View></TouchableOpacity>
      <TouchableOpacity style={[st.actionBtn,{backgroundColor:t.bgCard,borderColor:t.border,flex:1}]} onPress={pickImage}><Text style={{fontSize:20,color:t.accent}}>🖼️</Text><View><Text style={{fontSize:15,fontWeight:'700',color:t.text}}>上傳照片</Text><Text style={{fontSize:11,color:t.textSecondary}}>從相簿選擇</Text></View></TouchableOpacity>
    </View>

    {/* 藥品資料庫入口 */}
    <TouchableOpacity
      style={[st.card,{backgroundColor:t.bgCard,borderColor:t.border,flexDirection:'row',alignItems:'center',gap:12,marginTop:14}]}
      onPress={()=>setPage('drugList')}
      activeOpacity={0.7}
    >
      <View style={{width:44,height:44,borderRadius:12,backgroundColor:isDark?'rgba(74,158,255,0.25)':'rgba(45,125,210,0.12)',justifyContent:'center',alignItems:'center'}}>
        <Text style={{fontSize:22}}>📖</Text>
      </View>
      <View style={{flex:1}}>
        <Text style={{fontSize:15,fontWeight:'700',color:t.text}}>藥品資料庫</Text>
        <Text style={{fontSize:12,color:t.textSecondary}}>瀏覽全部 {DRUG_DATABASE.length} 種藥品</Text>
      </View>
      <Text style={{color:t.textMuted,fontSize:18}}>›</Text>
    </TouchableOpacity>

    <View style={{flexDirection:'row',gap:8,marginTop:14}}>
      <TextInput style={[st.input,{backgroundColor:t.bgInput,borderColor:t.border,color:t.text,flex:1}]} placeholder="輸入藥品名稱查詢（至少2個字）..." placeholderTextColor={t.textMuted} value={drugNameInput} onChangeText={setDrugNameInput} onSubmitEditing={consultByName} returnKeyType="search"/>
      <TouchableOpacity style={[st.submitBtn,{backgroundColor:t.accent}]} onPress={consultByName}><Text style={{color:'#fff',fontWeight:'700',fontSize:15}}>查詢</Text></TouchableOpacity>
    </View>
    <View style={[st.card,{backgroundColor:t.bgCard,borderColor:t.border,marginTop:14}]}>
      <View style={{flexDirection:'row',justifyContent:'space-between',marginBottom:10}}><Text style={{fontSize:16,fontWeight:'700',color:t.text}}>最近辨識</Text><TouchableOpacity onPress={clearHistory}><Text style={{fontSize:14,fontWeight:'700',color:t.accent}}>清除</Text></TouchableOpacity></View>
      {history.length===0?(<Text style={{fontSize:14,color:t.textSecondary}}>尚無辨識紀錄</Text>):(history.map((item,idx)=>(<TouchableOpacity key={idx} style={[st.historyItem,{backgroundColor:t.bgCard,borderColor:t.border}]} onPress={()=>doConsult(item.name,item.name)}><Text style={{color:t.textSecondary}}>🕐</Text><Text style={{flex:1,fontSize:14,fontWeight:'700',color:t.text}} numberOfLines={1}>{item.name}</Text><Text style={{fontSize:11,color:t.textSecondary}}>{item.time}</Text><Text style={{color:t.textSecondary}}>›</Text></TouchableOpacity>)))}
    </View>
    <Text style={{textAlign:'center',fontSize:12,color:t.textMuted,marginTop:16,lineHeight:18}}>＊本資訊僅供衛教參考，非診斷依據。{'\n'}用藥前請諮詢醫師或藥師。＊</Text>
  </ScrollView>);

  const renderResult=()=>{const citation=analyzeResult?parseCitation(analyzeResult.citation):{};const sections=analyzeResult?parseSections(analyzeResult.answer):[];return(
    <KeyboardAvoidingView style={{flex:1}} behavior={Platform.OS==='ios'?'padding':undefined}>
      <ScrollView ref={scrollRef} style={{flex:1}} contentContainerStyle={{padding:16,paddingBottom:20}}>
        {entryMode==='scan'&&analyzeResult&&analyzeResult.drug_name!=='無法辨識'&&(<>
          {selectedImage&&<Image source={{uri:selectedImage}} style={{width:'100%',height:200,borderRadius:16,marginBottom:12}}/>}
          <View style={[st.card,{backgroundColor:t.bgCard,borderColor:t.border}]}>
            <Text style={{fontSize:20,fontWeight:'900',color:t.text}}>{analyzeResult.drug_name}</Text>
            {citation.generic_name?<Text style={{fontSize:13,color:t.textSecondary,marginTop:4}}>{citation.generic_name}</Text>:null}
            {citation.brand_name&&!analyzeResult.drug_name.includes(citation.brand_name)?<Text style={{fontSize:13,color:t.textSecondary,marginTop:2}}>{citation.brand_name}</Text>:null}
            <View style={{flexDirection:'row',gap:8,marginTop:8,flexWrap:'wrap'}}>
              {citation.permit_no&&citation.permit_no.includes('第')&&<View style={[st.badge,{backgroundColor:'rgba(78,205,196,0.15)'}]}><Text style={{fontSize:12,fontWeight:'700',color:t.success}}>✅ TFDA 已驗證</Text></View>}
              {citation.permit_no&&!citation.permit_no.includes('台灣未上市')&&<View style={[st.badge,{backgroundColor:'rgba(78,205,196,0.15)'}]}><Text style={{fontSize:12,fontWeight:'700',color:t.success}}>📎 {citation.permit_no}</Text></View>}
            </View>
          </View>
          {sections.map(sec=>sec.title==='警語'?(<View key={sec.id} style={[st.card,{backgroundColor:'rgba(255,107,107,0.08)',borderColor:'rgba(255,107,107,0.3)'}]}><Text style={{fontSize:13,color:t.danger,fontWeight:'500'}}>⚠️ {sec.body}</Text></View>):(<View key={sec.id} style={[st.card,{backgroundColor:t.bgCard,borderColor:t.border}]}><Text style={{fontSize:16,fontWeight:'700',color:t.accent,marginBottom:8}}>{sec.icon} {sec.title}</Text><Text style={{fontSize:14,lineHeight:22,color:t.textSecondary}}>{sec.body}</Text></View>))}
        </>)}
        {entryMode==='scan'&&analyzeResult&&analyzeResult.drug_name==='無法辨識'&&(<View style={[st.card,{backgroundColor:'#FFFAF0',borderColor:'#FBD38D'}]}><Text style={{fontSize:14,color:'#744210'}}>⚠️ 無法辨識此藥品，建議重新拍攝或諮詢藥師</Text></View>)}
        {entryMode==='consult'&&(<View style={[st.card,{backgroundColor:t.bgCard,borderColor:t.border,alignItems:'center'}]}><Text style={{fontSize:36}}>🏥</Text><Text style={{fontSize:17,fontWeight:'700',color:t.text,marginTop:8}}>直接諮詢 AI 藥師</Text>{currentDrugName?<Text style={{fontSize:13,color:t.accent,marginTop:4}}>正在查詢：{currentDrugName}</Text>:<Text style={{fontSize:13,color:t.textSecondary,marginTop:4}}>請輸入藥品名稱（至少2個字）</Text>}</View>)}
        <View style={[st.card,{backgroundColor:t.bgCard,borderColor:t.border,flexDirection:'row',alignItems:'center',gap:12}]}>
          <View style={{width:44,height:44,borderRadius:12,backgroundColor:isDark?'rgba(74,158,255,0.25)':'rgba(45,125,210,0.12)',justifyContent:'center',alignItems:'center'}}><Text style={{fontSize:22}}>🏥</Text></View>
          <View style={{flex:1}}><Text style={{fontSize:15,fontWeight:'700',color:t.text}}>MediSnap AI 藥師</Text><View style={{flexDirection:'row',alignItems:'center',gap:6}}><View style={{width:8,height:8,borderRadius:4,backgroundColor:'#4ecdc4'}}/><Text style={{fontSize:12,color:'#4ecdc4'}}>線上中·TFDA仿單已載入</Text></View></View>
          <View style={{backgroundColor:'#EBF8FF',paddingHorizontal:10,paddingVertical:4,borderRadius:12}}><Text style={{fontSize:11,fontWeight:'700',color:t.accent}}>TFDA仿單</Text></View>
        </View>
        {chatMessages.map(msg=>(<View key={msg.id} style={{alignItems:msg.role==='user'?'flex-end':'flex-start',marginBottom:12}}><Text style={{fontSize:11,color:t.textMuted,marginBottom:4}}>{msg.role==='user'?'👤 你':'🏥 AI 藥師'}</Text><View style={{maxWidth:'85%',padding:12,borderRadius:16,backgroundColor:msg.role==='user'?t.accent:t.bgCard,borderWidth:msg.role==='assistant'?1:0,borderColor:t.border,borderBottomRightRadius:msg.role==='user'?4:16,borderBottomLeftRadius:msg.role==='assistant'?4:16}}><Text style={{fontSize:14,lineHeight:22,color:msg.role==='user'?'#fff':t.text}}>{msg.content}</Text></View></View>))}
        {isChatLoading&&(<View style={{alignItems:'flex-start',marginBottom:12}}><Text style={{fontSize:11,color:t.textMuted,marginBottom:4}}>🏥 AI 藥師</Text><View style={{padding:12,borderRadius:16,backgroundColor:t.bgCard,borderWidth:1,borderColor:t.border}}><Text style={{color:t.textMuted}}>思考中...</Text></View></View>)}
      </ScrollView>
      <View style={{borderTopWidth:1,borderTopColor:t.border,backgroundColor:isDark?'rgba(15,25,35,0.95)':'rgba(240,244,248,0.95)',paddingHorizontal:14,paddingVertical:10}}>
        <View style={{flexDirection:'row',gap:8}}>
          <TextInput style={[st.input,{backgroundColor:t.bgInput,borderColor:t.border,color:t.text,flex:1}]} placeholder={currentDrugName?'詢問關於'+currentDrugName+'的問題...':'請輸入藥品名稱（至少2個字）'} placeholderTextColor={t.textMuted} value={chatInput} onChangeText={setChatInput} onSubmitEditing={sendChat} returnKeyType="send"/>
          <TouchableOpacity style={{width:44,height:44,borderRadius:22,backgroundColor:chatInput.trim().length>=2?t.accent:t.border,justifyContent:'center',alignItems:'center'}} onPress={sendChat} disabled={chatInput.trim().length<2||isChatLoading}><Text style={{color:'#fff',fontSize:18,fontWeight:'700'}}>➤</Text></TouchableOpacity>
        </View>
      </View>
    </KeyboardAvoidingView>);};

  // ── 決定 header 標題和返回按鈕 ──
  const showBack = page === 'result' || page === 'drugList';
  const headerTitle = page === 'drugList' ? '📖 藥品資料庫' : null;
  const headerSubtitle = page === 'drugList' ? '共 '+filteredDrugs.length+' 種 · brand_name A-Z' : null;

  return(<SafeAreaView style={{flex:1,backgroundColor:t.bg}}><StatusBar barStyle={isDark?'light-content':'dark-content'}/>
    <View style={{flexDirection:'row',justifyContent:'space-between',alignItems:'center',paddingHorizontal:16,paddingVertical:12}}>
      {showBack?(<View style={{flexDirection:'row',alignItems:'center',gap:12}}>
        <TouchableOpacity onPress={goHome} style={{paddingVertical:8,paddingHorizontal:12,backgroundColor:t.bgCard,borderRadius:14,borderWidth:1,borderColor:t.border}}><Text style={{fontSize:15,fontWeight:'700',color:t.accent}}>← 返回</Text></TouchableOpacity>
        {headerTitle&&<View><Text style={{fontSize:18,fontWeight:'800',color:t.text}}>{headerTitle}</Text>{headerSubtitle&&<Text style={{fontSize:12,color:t.textSecondary}}>{headerSubtitle}</Text>}</View>}
      </View>):(<View><Text style={{fontSize:28,fontWeight:'900',color:t.text}}>MediSnap</Text><Text style={{fontSize:13,color:t.textSecondary}}>智慧藥師</Text></View>)}
      <TouchableOpacity style={{width:40,height:40,borderRadius:20,backgroundColor:t.bgCard,borderWidth:1,borderColor:t.border,justifyContent:'center',alignItems:'center'}} onPress={()=>setIsDark(!isDark)}><Text style={{fontSize:18}}>{isDark?'☀️':'🌙'}</Text></TouchableOpacity>
    </View>
    {page==='home'?renderHome():page==='drugList'?renderDrugList():renderResult()}
    <Modal visible={showPicker} transparent animationType="fade"><View style={{flex:1,backgroundColor:'rgba(0,0,0,0.6)',justifyContent:'center',padding:20}}><View style={{backgroundColor:t.bgCard,borderRadius:16,padding:20,maxHeight:'70%'}}><Text style={{fontSize:17,fontWeight:'700',color:t.text,marginBottom:14}}>找到多個藥品，請選擇：</Text><FlatList data={searchResults} keyExtractor={item=>item.display} renderItem={({item})=>(<TouchableOpacity style={{padding:14,marginBottom:8,backgroundColor:t.bgInput,borderRadius:12,borderWidth:1,borderColor:t.border}} onPress={()=>{setShowPicker(false);doConsult(item.drug_name,item.display);}}><Text style={{fontSize:15,fontWeight:'700',color:t.text}}>{item.drug_name}</Text><Text style={{fontSize:12,color:t.textSecondary,marginTop:2}}>{item.brand_name}/{item.generic_name}</Text></TouchableOpacity>)}/><TouchableOpacity onPress={()=>setShowPicker(false)} style={{marginTop:8,padding:10,alignItems:'center'}}><Text style={{color:t.textMuted,fontSize:14}}>取消</Text></TouchableOpacity></View></View></Modal>
    {isLoading&&(<View style={{position:'absolute',top:0,left:0,right:0,bottom:0,backgroundColor:'rgba(0,0,0,0.5)',justifyContent:'center',alignItems:'center',zIndex:100}}><View style={{backgroundColor:t.bgCard,borderRadius:20,padding:30,alignItems:'center'}}><ActivityIndicator size="large" color={t.accent}/><Text style={{fontSize:15,fontWeight:'700',color:t.text,marginTop:14}}>AI 辨識中...</Text></View></View>)}
  </SafeAreaView>);
}

const st=StyleSheet.create({card:{borderRadius:16,padding:16,marginBottom:12,borderWidth:1,shadowColor:'#000',shadowOffset:{width:0,height:4},shadowOpacity:0.15,shadowRadius:12,elevation:4},actionBtn:{flexDirection:'row',alignItems:'center',gap:10,padding:14,borderRadius:16,borderWidth:1},input:{padding:12,borderRadius:16,borderWidth:1,fontSize:15},submitBtn:{paddingHorizontal:20,paddingVertical:12,borderRadius:16,justifyContent:'center'},historyItem:{flexDirection:'row',alignItems:'center',gap:10,padding:10,borderRadius:16,borderWidth:1,marginBottom:8},badge:{paddingHorizontal:10,paddingVertical:4,borderRadius:8}});
