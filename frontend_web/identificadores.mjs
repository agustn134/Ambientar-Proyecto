// Sugerencia orientativa; nunca asigna una CURP o una homoclave oficial.
const ENTIDADES=['','AS','BC','BS','CC','CL','CM','CS','CH','DF','DG','GT','GR','HG','JC','MC','MN','MS','NT','NL','OC','PL','QT','QR','SP','SL','SR','TC','TS','TL','VZ','YN','ZS'];
const limpiar=v=>String(v??'').toUpperCase().replaceAll('Ñ','X').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^A-Z ]/g,'').trim();
const palabra=v=>limpiar(v).split(/\s+/).filter(p=>!['DE','DEL','LA','LAS','LOS','Y'].includes(p))[0]??'';
export function sugerirIdentificadores(v) {
  const p=palabra(v.apellidoPaterno),m=palabra(v.apellidoMaterno);
  let n=palabra(v.nombre);
  if(['MARIA','JOSE'].includes(n) && palabra(v.segundoNombre)) n=palabra(v.segundoNombre);
  if(!p || !m || !n || !/^\d{4}-\d{2}-\d{2}$/.test(v.fechaNacimiento??'')) return {rfc:'',curp:''};
  const letras=p[0]+(p.slice(1).match(/[AEIOU]/)?.[0]??'X')+m[0]+n[0];
  const fecha=v.fechaNacimiento.slice(2).replaceAll('-','');
  const rfc=letras+fecha;
  const entidad=Number(v.estadoNacimiento)===99?'NE':ENTIDADES[Number(v.estadoNacimiento)];
  const sexo=String(v.sexoId)==='1'?'H':String(v.sexoId)==='2'?'M':'';
  const consonante=s=>s.slice(1).match(/[B-DF-HJ-NP-TV-Z]/)?.[0]??'X';
  return {rfc,curp:entidad&&sexo?rfc+sexo+entidad+consonante(p)+consonante(m)+consonante(n):''};
}
