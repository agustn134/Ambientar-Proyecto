/**
 * Utilidades de presentación compartidas (sin dependencias del DOM global).
 * Iconos: Material Symbols (Outlined, peso 400) incrustados; sin CDN, compatibles con modo offline.
 */

export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/* Material Symbols (Google, variante Outlined, grosor 400, Apache-2.0).
   Trazados extraídos de @material-symbols/svg-400 0.49.0; viewBox 0 -960 960 960. */
const ICON_PATHS = {
  home: 'M220-180h150v-250h220v250h150v-390L480-765 220-570v390Zm-60 60v-480l320-240 320 240v480H530v-250H430v250H160Zm320-353Z',
  grid: 'M179-179q-19-19-19-47t19-47q19-19 47-19t47 19q19 19 19 47t-19 47q-19 19-47 19t-47-19Zm254 0q-19-19-19-47t19-47q19-19 47-19t47 19q19 19 19 47t-19 47q-19 19-47 19t-47-19Zm254 0q-19-19-19-47t19-47q19-19 47-19t47 19q19 19 19 47t-19 47q-19 19-47 19t-47-19ZM179-433q-19-19-19-47t19-47q19-19 47-19t47 19q19 19 19 47t-19 47q-19 19-47 19t-47-19Zm254 0q-19-19-19-47t19-47q19-19 47-19t47 19q19 19 19 47t-19 47q-19 19-47 19t-47-19Zm254 0q-19-19-19-47t19-47q19-19 47-19t47 19q19 19 19 47t-19 47q-19 19-47 19t-47-19ZM179-687q-19-19-19-47t19-47q19-19 47-19t47 19q19 19 19 47t-19 47q-19 19-47 19t-47-19Zm254 0q-19-19-19-47t19-47q19-19 47-19t47 19q19 19 19 47t-19 47q-19 19-47 19t-47-19Zm254 0q-19-19-19-47t19-47q19-19 47-19t47 19q19 19 19 47t-19 47q-19 19-47 19t-47-19Z',
  history: 'M477-120q-149 0-253-105.5T120-481h60q0 125 86 213t211 88q127 0 215-89t88-216q0-124-89-209.5T477-780q-68 0-127.5 31T246-667h105v60H142v-208h60v106q52-61 123.5-96T477-840q75 0 141 28t115.5 76.5Q783-687 811.5-622T840-482q0 75-28.5 141t-78 115Q684-177 618-148.5T477-120Zm128-197L451-469v-214h60v189l137 134-43 43Z',
  person: 'M372-523q-42-42-42-108t42-108q42-42 108-42t108 42q42 42 42 108t-42 108q-42 42-108 42t-108-42ZM160-160v-94q0-38 19-65t49-41q67-30 128.5-45T480-420q62 0 123 15.5T731-360q31 14 50 41t19 65v94H160Zm60-60h520v-34q0-16-9.5-30.5T707-306q-64-31-117-42.5T480-360q-57 0-111 11.5T252-306q-14 7-23 21.5t-9 30.5v34Zm324.5-346.5Q570-592 570-631t-25.5-64.5Q519-721 480-721t-64.5 25.5Q390-670 390-631t25.5 64.5Q441-541 480-541t64.5-25.5ZM480-631Zm0 411Z',
  receipt: 'M222-80q-43.75 0-74.37-30.63Q117-141.25 117-185v-125h127v-570l59.8 60 59.8-60 59.8 60 59.8-60 59.8 60 60-60 60 60 60-60 60 60 60-60v695q0 43.75-30.62 74.37Q781.75-80 738-80H222Zm516-60q20 0 32.5-12.5T783-185v-595H304v470h389v125q0 20 12.5 32.5T738-140ZM357-622v-60h240v60H357Zm0 134v-60h240v60H357Zm333-134q-12 0-21-9t-9-21q0-12 9-21t21-9q12 0 21 9t9 21q0 12-9 21t-21 9Zm0 129q-12 0-21-9t-9-21q0-12 9-21t21-9q12 0 21 9t9 21q0 12-9 21t-21 9ZM221-140h412v-110H177v65q0 20 12.65 32.5T221-140Zm-44 0v-110 110Z',
  sync: 'M167-160v-60h130l-15-12q-64-51-93-111t-29-134q0-106 62.5-190.5T387-784v62q-75 29-121 96.5T220-477q0 63 23.5 109.5T307-287l30 21v-124h60v230H167Zm407-15v-63q76-29 121-96.5T740-483q0-48-23.5-97.5T655-668l-29-26v124h-60v-230h230v60H665l15 14q60 56 90 120t30 123q0 106-62 191T574-175Z',
  eye: 'M600.5-379.5Q650-429 650-500t-49.5-120.5Q551-670 480-670t-120.5 49.5Q310-571 310-500t49.5 120.5Q409-330 480-330t120.5-49.5Zm-200-41Q368-453 368-500t32.5-79.5Q433-612 480-612t79.5 32.5Q592-547 592-500t-32.5 79.5Q527-388 480-388t-79.5-32.5ZM216-283Q98-366 40-500q58-134 176-217t264-83q146 0 264 83t176 217q-58 134-176 217t-264 83q-146 0-264-83Zm264-217Zm222.5 174.5Q804-391 857-500q-53-109-154.5-174.5T480-740q-121 0-222.5 65.5T102-500q54 109 155.5 174.5T480-260q121 0 222.5-65.5Z',
  eyeOff: 'm629-419-44-44q26-71-27-118t-115-24l-44-44q17-11 38-16t43-5q71 0 120.5 49.5T650-500q0 22-5.5 43.5T629-419Zm129 129-40-40q49-36 85.5-80.5T857-500q-50-111-150-175.5T490-740q-42 0-86 8t-69 19l-46-47q35-16 89.5-28T485-800q143 0 261.5 81.5T920-500q-26 64-67 117t-95 93Zm58 226L648-229q-35 14-79 21.5t-89 7.5q-146 0-265-81.5T40-500q20-52 55.5-101.5T182-696L56-822l42-43 757 757-39 44ZM223-654q-37 27-71.5 71T102-500q51 111 153.5 175.5T488-260q33 0 65-4t48-12l-64-64q-11 5-27 7.5t-30 2.5q-70 0-120-49t-50-121q0-15 2.5-30t7.5-27l-97-97Zm305 142Zm-116 58Z',
  check: 'm421-298 283-283-46-45-237 237-120-120-45 45 165 166Zm59 218q-82 0-155-31.5t-127.5-86Q143-252 111.5-325T80-480q0-83 31.5-156t86-127Q252-817 325-848.5T480-880q83 0 156 31.5T763-763q54 54 85.5 127T880-480q0 82-31.5 155T763-197.5q-54 54.5-127 86T480-80Zm0-60q142 0 241-99.5T820-480q0-142-99-241t-241-99q-141 0-240.5 99T140-480q0 141 99.5 240.5T480-140Zm0-340Z',
  alert: 'm40-120 440-760 440 760H40Zm104-60h672L480-760 144-180Zm361.5-65.68q8.5-8.67 8.5-21.5 0-12.82-8.68-21.32-8.67-8.5-21.5-8.5-12.82 0-21.32 8.68-8.5 8.67-8.5 21.5 0 12.82 8.68 21.32 8.67 8.5 21.5 8.5 12.82 0 21.32-8.68ZM454-348h60v-224h-60v224Zm26-122Z',
  info: 'M453-280h60v-240h-60v240Zm50.5-323.2q9.5-9.2 9.5-22.8 0-14.45-9.48-24.22-9.48-9.78-23.5-9.78t-23.52 9.78Q447-640.45 447-626q0 13.6 9.48 22.8 9.48 9.2 23.5 9.2t23.52-9.2ZM480.27-80q-82.74 0-155.5-31.5Q252-143 197.5-197.5t-86-127.34Q80-397.68 80-480.5t31.5-155.66Q143-709 197.5-763t127.34-85.5Q397.68-880 480.5-880t155.66 31.5Q709-817 763-763t85.5 127Q880-563 880-480.27q0 82.74-31.5 155.5Q817-252 763-197.68q-54 54.31-127 86Q563-80 480.27-80Zm.23-60Q622-140 721-239.5t99-241Q820-622 721.19-721T480-820q-141 0-240.5 98.81T140-480q0 141 99.5 240.5t241 99.5Zm-.5-340Z',
  clock: 'm627-287 45-45-159-160v-201h-60v225l174 181ZM480-80q-82 0-155-31.5t-127.5-86Q143-252 111.5-325T80-480q0-82 31.5-155t86-127.5Q252-817 325-848.5T480-880q82 0 155 31.5t127.5 86Q817-708 848.5-635T880-480q0 82-31.5 155t-86 127.5Q708-143 635-111.5T480-80Zm0-400Zm0 340q140 0 240-100t100-240q0-140-100-240T480-820q-140 0-240 100T140-480q0 140 100 240t240 100Z',
  wifiOff: 'M805-69 411-463q-54 13-99.5 42T232-357l-63-63q37-37 76.5-65t94.5-50L229-646q-47 23-89 54.5T63-526L0-589q36-37 77-69t84-55l-92-92 43-43 736 736-43 43Zm-388-85q-27-27-27-63t27-63q27-27 63-27t63 27q27 27 27 63t-27 63q-27 27-63 27t-63-27Zm311-203q-33-32-60-51.5T599-447L486-560q95 2 167.5 39T791-420l-63 63Zm169-169q-88-84-192.5-134T480-710q-37 0-71 4.5T352-693l-73-73q44-16 95.5-25t105.5-9q140 0 263.5 58T960-589l-63 63Z',
  shield: 'm436-347 228-228-42-41-183 183-101-101-44 44 142 143Zm44 266q-140-35-230-162.5T160-523v-238l320-120 320 120v238q0 152-90 279.5T480-81Zm0-62q115-38 187.5-143.5T740-523v-196l-260-98-260 98v196q0 131 72.5 236.5T480-143Zm0-337Z',
  back: 'm274-450 248 248-42 42-320-320 320-320 42 42-248 248h526v60H274Z',
  search: 'M796-121 533-384q-30 26-70 40.5T378-329q-108 0-183-75t-75-181q0-106 75-181t182-75q106 0 180.5 75T632-585q0 43-14 83t-42 75l264 262-44 44ZM377-389q81 0 138-57.5T572-585q0-81-57-138.5T377-781q-82 0-139.5 57.5T180-585q0 81 57.5 138.5T377-389Z',
  chevron: 'M530-481 332-679l43-43 241 241-241 241-43-43 198-198Z',
  close: 'm249-207-42-42 231-231-231-231 42-42 231 231 231-231 42 42-231 231 231 231-42 42-231-231-231 231Z',
  copy: 'M300-200q-24 0-42-18t-18-42v-560q0-24 18-42t42-18h440q24 0 42 18t18 42v560q0 24-18 42t-42 18H300Zm0-60h440v-560H300v560ZM180-80q-24 0-42-18t-18-42v-620h60v620h500v60H180Zm120-180v-560 560Z',
  logout: 'M180-120q-24 0-42-18t-18-42v-600q0-24 18-42t42-18h299v60H180v600h299v60H180Zm486-185-43-43 102-102H360v-60h363L621-612l43-43 176 176-174 174Z',
  phone: 'M795-120q-116 0-236.5-56T335-335Q232-438 176-558.5T120-795q0-19.29 12.86-32.14Q145.71-840 165-840h140q14 0 24 10t14 25l26.93 125.64Q372-665 369.5-653.5t-10.73 19.73L259-533q26 44 55 82t64 72q37 38 78 69.5t86 55.5l95-98q10-11 23.15-15 13.15-4 25.85-2l119 26q15 4 25 16.04 10 12.05 10 26.96v135q0 19.29-12.86 32.14Q814.29-120 795-120ZM229-588l81-82-23-110H180q2 42 13.5 88.5T229-588Zm369 363q41 19 89 31t93 14v-107l-103-21-79 83ZM229-588Zm369 363Z',
  bank: 'M212-241v-339h60v339h-60Zm242 0v-339h60v339h-60ZM80-121v-60h800v60H80Zm608-120v-339h60v339h-60ZM80-640v-53l400-228 400 228v53H80Zm134-60h532-532Zm0 0h532L480-852 214-700Z',
  wallet: 'M180-233v53-600 547Zm0 113q-24.75 0-42.37-17.63Q120-155.25 120-180v-600q0-24.75 17.63-42.38Q155.25-840 180-840h600q24.75 0 42.38 17.62Q840-804.75 840-780v134h-60v-134H180v600h600v-133h60v133q0 24.75-17.62 42.37Q804.75-120 780-120H180Zm358-173q-30.52 0-52.26-21.44Q464-335.89 464-366v-227q0-30.11 21.74-51.56Q507.48-666 538-666h270q30.53 0 52.26 21.44Q882-623.11 882-593v227q0 30.11-21.74 51.56Q838.53-293 808-293H538Zm284-60v-253H524v253h298Zm-124.5-81.96Q716-453.92 716-481q0-26.25-19-44.63Q678-544 652-544t-45 18.37q-19 18.38-19 44.63 0 27.08 18.74 46.04Q625.47-416 652.24-416q26.76 0 45.26-18.96Z',
  box: 'M180-80q-24.75 0-42.37-17.63Q120-115.25 120-140v-483q-17-6-28.5-21.39T80-680v-140q0-24.75 17.63-42.38Q115.25-880 140-880h680q24.75 0 42.38 17.62Q880-844.75 880-820v140q0 20.22-11.5 35.61T840-623v483q0 24.75-17.62 42.37Q804.75-80 780-80H180Zm0-540v480h600v-480H180Zm-40-60h680v-140H140v140Zm220 260h240v-60H360v60Zm120 40Z',
  film: 'm140-800 74 152h130l-74-152h89l74 152h130l-74-152h89l74 152h130l-74-152h112q24 0 42 18t18 42v520q0 24-18 42t-42 18H140q-24 0-42-18t-18-42v-520q0-24 18-42t42-18Zm0 212v368h680v-368H140Zm0 0v368-368Z',
  drop: 'M479-208q16 0 24.5-5.5T512-230q0-11-8.5-17t-25.5-6q-42 0-85.5-26.5T337-373q-2-9-9-14.5t-15-5.5q-11 0-17 8.5t-4 17.5q15 84 71 121.5T479-208Zm-227.5 34Q160-268 160-408q0-100 79.5-217.5T480-880q161 137 240.5 254.5T800-408q0 140-91.5 234T480-80q-137 0-228.5-94ZM666-216.5Q740-293 740-408q0-79-66.5-179.5T480-800Q353-688 286.5-587.5T220-408q0 115 74 191.5T480-140q112 0 186-76.5ZM480-480Z',
  toll: 'M373-253q-93-93-93-227t93-227q93-93 227-93t227 93q93 93 93 227t-93 227q-93 93-227 93t-227-93Zm-79 81q-113-14-183.5-103.5T40-480q0-115 70.5-204.5T294-788v58q-88 16-141 87.5T100-480q0 91 53 162.5T294-230v58Zm306-308Zm183.5 183.5Q860-373 860-480t-76.5-183.5Q707-740 600-740t-183.5 76.5Q340-587 340-480t76.5 183.5Q493-220 600-220t183.5-76.5Z',
  dice: 'M335.5-264.62q14.5-14.62 14.5-35.5 0-20.88-14.62-35.38-14.62-14.5-35.5-14.5-20.88 0-35.38 14.62-14.5 14.62-14.5 35.5 0 20.88 14.62 35.38 14.62 14.5 35.5 14.5 20.88 0 35.38-14.62Zm0-360q14.5-14.62 14.5-35.5 0-20.88-14.62-35.38-14.62-14.5-35.5-14.5-20.88 0-35.38 14.62-14.5 14.62-14.5 35.5 0 20.88 14.62 35.38 14.62 14.5 35.5 14.5 20.88 0 35.38-14.62Zm180 180q14.5-14.62 14.5-35.5 0-20.88-14.62-35.38-14.62-14.5-35.5-14.5-20.88 0-35.38 14.62-14.5 14.62-14.5 35.5 0 20.88 14.62 35.38 14.62 14.5 35.5 14.5 20.88 0 35.38-14.62Zm180 180q14.5-14.62 14.5-35.5 0-20.88-14.62-35.38-14.62-14.5-35.5-14.5-20.88 0-35.38 14.62-14.5 14.62-14.5 35.5 0 20.88 14.62 35.38 14.62 14.5 35.5 14.5 20.88 0 35.38-14.62Zm0-360q14.5-14.62 14.5-35.5 0-20.88-14.62-35.38-14.62-14.5-35.5-14.5-20.88 0-35.38 14.62-14.5 14.62-14.5 35.5 0 20.88 14.62 35.38 14.62 14.5 35.5 14.5 20.88 0 35.38-14.62ZM180-120q-24 0-42-18t-18-42v-600q0-24 18-42t42-18h600q24 0 42 18t18 42v600q0 24-18 42t-42 18H180Zm0-60h600v-600H180v600Zm0-600v600-600Z',
  wifi: 'M417-154q-27-27-27-63t27-63q27-27 63-27t63 27q27 27 27 63t-27 63q-27 27-63 27t-63-27ZM232-357l-63-63q70-70 146.5-105T480-560q88 0 164.5 35T791-420l-63 63q-61-61-123-87t-125-26q-63 0-125 26t-123 87ZM63-526 0-589q93-95 216.5-153T480-800q140 0 263.5 58T960-589l-63 63q-88-84-192.5-134T480-710q-120 0-224.5 50T63-526Z',
  sim: 'M274-193h60v-60h-60v60Zm0-156h60v-166h-60v166Zm174 156h60v-170h-60v170Zm0-262h60v-60h-60v60Zm182 262h60v-60h-60v60Zm0-156h60v-166h-60v166ZM220-80q-24 0-42-18t-18-42v-501l239-239h341q24 0 42 18t18 42v680q0 24-18 42t-42 18H220Zm0-60h520v-680H426L220-613.88V-140Zm0 0h520-520Z',
  tag: 'M863-404 557-97q-9 8.5-20.25 12.75T514.25-80Q503-80 492-84.5T472-97L98-472q-8-8-13-18.96-5-10.95-5-23.04v-306q0-24.75 17.63-42.38Q115.25-880 140-880h307q12.07 0 23.39 4.87Q481.7-870.25 490-862l373 373q9.39 9 13.7 20.25 4.3 11.25 4.3 22.5t-4.5 22.75Q872-412 863-404ZM516-138l306-307-375-375H140v304l376 378ZM245-664q21 0 36.5-15.5T297-716q0-21-15.5-36.5T245-768q-21 0-36.5 15.5T193-716q0 21 15.5 36.5T245-664Zm236 185Z',
  flask: 'M172-120q-41.78 0-59.39-39T124-230l248-280v-270h-52q-12.75 0-21.37-8.68-8.63-8.67-8.63-21.5 0-12.82 8.63-21.32 8.62-8.5 21.37-8.5h320q12.75 0 21.38 8.68 8.62 8.67 8.62 21.5 0 12.82-8.62 21.32-8.63 8.5-21.38 8.5h-52v270l248 280q29 32 11.39 71T788-120H172Zm-12-60h640L528-488v-292h-96v292L160-180Zm318-300Z',
  plus: 'M450-450H200v-60h250v-250h60v250h250v60H510v250h-60v-250Z',
  lock: 'M220-80q-24.75 0-42.37-17.63Q160-115.25 160-140v-434q0-24.75 17.63-42.38Q195.25-634 220-634h70v-96q0-78.85 55.61-134.42Q401.21-920 480.11-920q78.89 0 134.39 55.58Q670-808.85 670-730v96h70q24.75 0 42.38 17.62Q800-598.75 800-574v434q0 24.75-17.62 42.37Q764.75-80 740-80H220Zm0-60h520v-434H220v434Zm314.5-162.03Q557-324.06 557-355q0-30-22.67-54.5t-54.5-24.5q-31.83 0-54.33 24.5t-22.5 55q0 30.5 22.67 52.5t54.5 22q31.83 0 54.33-22.03ZM350-634h260v-96q0-54.17-37.88-92.08-37.88-37.92-92-37.92T388-822.08q-38 37.91-38 92.08v96ZM220-140v-434 434Z',
  mail: 'M140-160q-24 0-42-18t-18-42v-520q0-24 18-42t42-18h680q24 0 42 18t18 42v520q0 24-18 42t-42 18H140Zm340-302L140-685v465h680v-465L480-462Zm0-60 336-218H145l335 218ZM140-685v-55 520-465Z',
  error: 'M503.5-289.48q9.5-9.48 9.5-23.5t-9.48-23.52q-9.48-9.5-23.5-9.5t-23.52 9.48q-9.5 9.48-9.5 23.5t9.48 23.52q9.48 9.5 23.5 9.5t23.52-9.48ZM453-433h60v-253h-60v253Zm27.27 353q-82.74 0-155.5-31.5Q252-143 197.5-197.5t-86-127.34Q80-397.68 80-480.5t31.5-155.66Q143-709 197.5-763t127.34-85.5Q397.68-880 480.5-880t155.66 31.5Q709-817 763-763t85.5 127Q880-563 880-480.27q0 82.74-31.5 155.5Q817-252 763-197.68q-54 54.31-127 86Q563-80 480.27-80Zm.23-60Q622-140 721-239.5t99-241Q820-622 721.19-721T480-820q-141 0-240.5 98.81T140-480q0 141 99.5 240.5t241 99.5Zm-.5-340Z',
  hourglass: 'M308-140h344v-127q0-72-50-121.5T480-438q-72 0-122 49.5T308-267v127ZM160-80v-60h88v-127q0-71 40-129t106-84q-66-27-106-85t-40-129v-126h-88v-60h640v60h-88v126q0 71-40 129t-106 85q66 26 106 84t40 129v127h88v60H160Z',
  print: 'M658-648v-132H302v132h-60v-192h476v192h-60Zm-518 60h680-680Zm599 95q12 0 21-9t9-21q0-12-9-21t-21-9q-12 0-21 9t-9 21q0 12 9 21t21 9Zm-81 313v-192H302v192h356Zm60 60H242v-176H80v-246q0-45.05 30.5-75.53Q141-648 186-648h588q45.05 0 75.53 30.47Q880-587.05 880-542v246H718v176Zm102-236v-186.21Q820-562 806.78-575q-13.23-13-32.78-13H186q-19.55 0-32.77 13.22Q140-561.55 140-542v186h102v-76h476v76h102Z',
  refresh: 'M480-160q-133 0-226.5-93.5T160-480q0-133 93.5-226.5T480-800q85 0 149 34.5T740-671v-129h60v254H546v-60h168q-38-60-97-97t-137-37q-109 0-184.5 75.5T220-480q0 109 75.5 184.5T480-220q83 0 152-47.5T728-393h62q-29 105-115 169t-195 64Z',
};

export function icon(name, { cls = '', label = null } = {}) {
  const d = ICON_PATHS[name] ?? ICON_PATHS.info;
  const a11y = label
    ? `role="img" aria-label="${escapeHtml(label)}"`
    : 'aria-hidden="true" focusable="false"';
  return `<svg class="icon ${escapeHtml(cls)}" viewBox="0 -960 960 960" fill="currentColor" ${a11y}><path d="${d}"/></svg>`;
}

/**
 * Nombres de categoría `idCatTipoServicio`: mismo mapeo documentado que
 * `gpago_app/lib/models/catalog_categories.dart` (colección Postman PuntoRed).
 * Un id fuera de la tabla se rotula "Otros servicios"; nunca se inventa un nombre.
 */
const CATEGORY_NAMES = {
  1: 'Movistar', 2: 'Telcel', 3: 'AT&T', 4: 'Unefon', 5: 'Pago de servicios',
  6: 'Nextel', 7: 'Impuestos y gobierno', 8: 'Productos financieros',
  9: 'Productos por catálogo', 10: 'Servicios de prepago', 11: 'Entretenimiento',
  12: 'Virgin', 13: 'Otras recargas', 14: 'Seguros', 15: 'Derechos de agua',
  16: 'Juegos y sorteos', 17: 'MazTiempo', 18: 'Autopistas y transportes',
  19: 'Internet de prepago',
};

const CATEGORY_ICONS = {
  1: 'phone', 2: 'phone', 3: 'phone', 4: 'phone', 5: 'receipt', 6: 'phone',
  7: 'bank', 8: 'wallet', 9: 'box', 10: 'sim', 11: 'film', 12: 'phone',
  13: 'plus', 14: 'shield', 15: 'drop', 16: 'dice', 17: 'clock', 18: 'toll',
  19: 'wifi',
};

export function nombreCategoria(id) {
  if (id === null || id === undefined) return 'Sin categoría';
  return CATEGORY_NAMES[id] ?? 'Otros servicios';
}

export function iconoCategoria(id) {
  return CATEGORY_ICONS[id] ?? 'tag';
}

/** Iniciales para el respaldo visual de un servicio (sin logos de terceros sin verificar). */
export function iniciales(texto) {
  const words = String(texto || '').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return 'G';
  const first = words[0][0] ?? '';
  const second = words.length > 1 ? words[1][0] : '';
  return (first + second).toUpperCase();
}

/** Visual de servicio: icono de categoría documentada o iniciales. */
export function serviceVisual(producto) {
  const catId = producto?.idCatTipoServicio;
  const id=Number(producto?.idServicio);
  if(Number.isSafeInteger(id) && id>0) {
    return `<span class="service-visual service-logo" aria-hidden="true"><span data-logo-fallback>${icon(CATEGORY_ICONS[catId] ?? 'tag')}</span><img data-service-logo loading="lazy" decoding="async" referrerpolicy="no-referrer" alt="" width="44" height="44" src="https://gestopago.portalventas.net/sistema/images/gestopago/servicios/${id}.png"></span>`;
  }
  if (catId !== null && catId !== undefined && CATEGORY_ICONS[catId]) {
    return `<span class="service-visual">${icon(CATEGORY_ICONS[catId])}</span>`;
  }
  return `<span class="service-visual" aria-hidden="true">${escapeHtml(iniciales(producto?.producto || producto?.servicio))}</span>`;
}

/** Banner de estado: distinguible por icono y texto, no solo por color. */
export function renderBanner(fb) {
  // Las confirmaciones breves (`transient`) se avisan con un toast temporal, no con un banner fijo.
  if (!fb || fb.transient) return '';
  const map = {
    success: ['status-success', 'check', 'Éxito'],
    rejected: ['status-rejected', 'alert', 'Error'],
    network: ['status-network', 'wifiOff', 'Comunicación'],
    simulacion: ['status-simulacion', 'flask', 'Simulación'],
    pending: ['status-pending', 'clock', 'Pendiente'],
  };
  const [cls, iconName, sr] = map[fb.tone] ?? map.pending;
  const role = fb.tone === 'rejected' || fb.tone === 'network' ? 'alert' : 'status';
  return `
    <div class="status-banner ${cls}" role="${role}" data-tone="${escapeHtml(fb.tone || 'pending')}">
      <div class="status-header">
        <span class="status-icon">${icon(iconName)}<span class="sr-only">${sr}: </span></span>
        <h2>${escapeHtml(fb.title)}</h2>
      </div>
      <p>${escapeHtml(fb.description)}</p>
    </div>
  `;
}

export function renderLoading(texto = 'Cargando…') {
  return `
    <div class="card" role="status" aria-live="polite" data-state="loading">
      <p class="help-text">${escapeHtml(texto)}</p>
      <span class="skeleton" aria-hidden="true" style="width: 70%"></span>
      <span class="skeleton" aria-hidden="true" style="width: 45%"></span>
    </div>
  `;
}

export function renderEmpty({ titulo, descripcion, iconName = 'info', accion = '' }) {
  return `
    <div class="card state-block stack-sm" data-state="empty">
      ${icon(iconName)}
      <h2>${escapeHtml(titulo)}</h2>
      <p class="help-text">${escapeHtml(descripcion)}</p>
      ${accion}
    </div>
  `;
}

/* ───────────── Toasts (avisos temporales) ─────────────
   Solo para confirmaciones breves. Los errores de campo van junto al campo y los resultados de pago
   pendientes o que exigen acción usan `renderBanner` (persistente). Sin datos sensibles. */
const TOAST_ICONS = { success: 'check', info: 'info', warning: 'alert', error: 'alert' };
const TOAST_LABELS = { success: 'Listo', info: 'Aviso', warning: 'Atención', error: 'Error' };

export function createToaster(doc, win, { regionId = 'toast-region', duration = 4000, max = 3 } = {}) {
  const region = doc.getElementById(regionId);
  const timers = new Map();
  const quitar = (el) => {
    const t = timers.get(el);
    if (t) win.clearTimeout(t);
    timers.delete(el);
    el.remove();
  };
  return {
    /** Muestra un toast. `key` evita duplicados mientras siga visible. Devuelve el elemento o null. */
    show({ message, tone = 'success', key = message }) {
      if (!region || !message) return null;
      const dup = [...region.children].find((el) => el.dataset.key === key);
      if (dup) return dup;
      while (region.children.length >= max) quitar(region.firstElementChild);
      const el = doc.createElement('div');
      el.className = `toast toast-${tone}`;
      el.dataset.key = key;
      el.dataset.tone = tone;
      el.innerHTML = `${icon(TOAST_ICONS[tone] ?? 'info', { cls: 'icon-sm' })}<p><span class="sr-only">${TOAST_LABELS[tone] ?? 'Aviso'}: </span>${escapeHtml(message)}</p><button type="button" class="toast-close" aria-label="Cerrar aviso">${icon('close', { cls: 'icon-sm' })}</button>`;
      el.querySelector('.toast-close')?.addEventListener('click', () => quitar(el));
      region.appendChild(el);
      timers.set(el, win.setTimeout(() => quitar(el), duration));
      return el;
    },
    clear() { [...region?.children ?? []].forEach(quitar); },
  };
}

/* ───────────── Paginación unificada y accesible ───────────── */

/** Calcula los elementos visibles de paginación (base 0): números de página y elipsis `'...'`. */
export function buildPaginationItems(page, totalPages) {
  const total = Math.max(0, Number(totalPages) || 0);
  if (total <= 1) return total === 1 ? [0] : [];
  const current = Math.min(Math.max(0, Number(page) || 0), total - 1);
  if (total <= 7) return Array.from({ length: total }, (_, i) => i);

  const items = [0];
  const start = Math.max(1, current - 1);
  const end = Math.min(total - 2, current + 1);
  if (start > 1) items.push('...');
  for (let i = start; i <= end; i += 1) items.push(i);
  if (end < total - 2) items.push('...');
  items.push(total - 1);
  return items;
}

/** Renderiza `Anterior | 1 | 2 | 3 | … | Siguiente` dentro de `<nav aria-label="...">`. */
export function renderPagination({ page, totalPages, busy = false, idPrefix, label = 'Paginación' }) {
  const total = Math.max(0, Number(totalPages) || 0);
  if (total <= 0) return '';
  const current = Math.min(Math.max(0, Number(page) || 0), total - 1);
  const items = buildPaginationItems(current, total);
  const prevDisabled = current <= 0 || busy;
  const nextDisabled = current + 1 >= total || busy;

  const pagesHtml = items.map((item) => {
    if (item === '...') {
      return '<li class="pagination-gap"><span class="pagination-ellipsis" aria-hidden="true">…</span></li>';
    }
    const isCurrent = item === current;
    return `<li class="pagination-page ${isCurrent ? 'is-current' : ''}"><button type="button" class="pagination-btn" id="${escapeHtml(idPrefix)}-page-${item}" data-page="${item}" ${isCurrent ? 'aria-current="page"' : ''} ${busy ? 'disabled' : ''} aria-label="Página ${item + 1}">${item + 1}</button></li>`;
  }).join('');

  return `
    <nav class="pagination" aria-label="${escapeHtml(label)}" data-pagination="${escapeHtml(idPrefix)}">
      <p class="pagination-caption" role="status">Página ${current + 1} de ${total}</p>
      <ul class="pagination-list">
        <li><button type="button" class="pagination-btn" id="${escapeHtml(idPrefix)}-prev" ${prevDisabled ? 'disabled' : ''}>Anterior</button></li>
        ${pagesHtml}
        <li><button type="button" class="pagination-btn" id="${escapeHtml(idPrefix)}-next" ${nextDisabled ? 'disabled' : ''}>Siguiente</button></li>
      </ul>
    </nav>`;
}

export function bindPagination(docOrRoot, idPrefix, { page, totalPages, onPage }) {
  const total = Math.max(0, Number(totalPages) || 0);
  if (total <= 0) return;
  const current = Math.min(Math.max(0, Number(page) || 0), total - 1);
  const byId = (id) => (typeof docOrRoot?.getElementById === 'function'
    ? docOrRoot.getElementById(id)
    : docOrRoot?.querySelector?.(`#${id}`));
  byId(`${idPrefix}-prev`)?.addEventListener('click', () => {
    if (current > 0) onPage(current - 1);
  });
  byId(`${idPrefix}-next`)?.addEventListener('click', () => {
    if (current + 1 < total) onPage(current + 1);
  });
  for (const item of buildPaginationItems(current, total)) {
    if (item === '...') continue;
    byId(`${idPrefix}-page-${item}`)?.addEventListener('click', () => {
      if (item !== current) onPage(item);
    });
  }
}
