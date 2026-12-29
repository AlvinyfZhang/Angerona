import {createContext,useContext} from 'react'
import messages from './messages.json'
export const languages=['en','zh-CN','zh-TW']
export const Locale=createContext('en')
export const useStrings=()=>translator(useContext(Locale))
const dynamic=[
 [/^第 (\d+) 页$/,'page'],[/^第 (\d+) 行$/,'line'],[/^第 (\d+) 行 · 第 (\d+) 列$/,'position'],[/^(\d+) 行 (\d+) 列$/,'cell'],
 [/^内嵌图片 (\d+)$/,'embedded'],[/^工作表 (\d+)$/,'sheet'],[/^幻灯片 (\d+)$/,'slide'],[/^版式 (\d+)$/,'layout'],[/^母版 (\d+)$/,'master'],
 [/^正在检查内嵌图片 (\d+)$/,'checkImage'],[/^正在识别 TIFF 第 (\d+) 页$/,'checkTiff'],[/^正在读取第 (\d+) \/ (\d+) 页$/,'readPage'],
 [/^本地 OCR · 第 (\d+) \/ (\d+) 页$/,'ocrPage'],[/^分析人名与单位 · (\d+)%$/,'entities'],[/^补充区域 (\d+)$/,'area']
]
export function translator(locale){
 const index=languages.indexOf(locale)
 function t(key,...args){
   if(!key)return ''
   let entry=Object.hasOwn(messages,key)?messages[key]:null
   if(!entry){
    for(const [pattern,k] of dynamic){
     const m=key.match(pattern)
     if(m)return t(k,...m.slice(1))
    }
    if(key.includes(' · '))return key.split(' · ').map(item=>t(item)).join(' · ')
    return key
   }
   return (entry[index]||entry[0]).replace(/\{(\d+)\}/g,(_,i)=>String(args[i]??''))
 }
 return t
}
