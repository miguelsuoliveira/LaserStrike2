export function createKillFeed() {
  const list=document.createElement('ol');
  list.className='kill-feed';
  list.setAttribute('aria-label','Kill feed');
  list.hidden=true;
  document.body.append(list);
  const rows=new Map();
  let matchKey;

  return (match,visible,now)=>{
    const key=match?.id || match;
    if (key!==matchKey) {
      matchKey=key;
      rows.clear();
      list.replaceChildren();
    }
    if (!visible || !match?.killFeed?.length) {
      list.hidden=true;
      return;
    }
    const entries=match.killFeed.filter(entry=>entry.expiresAt>now);
    for (const [id,row] of rows) {
      if (entries.some(entry=>entry.id===id)) continue;
      row.remove();
      rows.delete(id);
    }
    for (const {id,killer,victim} of entries) {
      if (rows.has(id)) continue;
      const row=document.createElement('li');
      row.textContent=`${killer} killed ${victim}`;
      rows.set(id,row);
      list.prepend(row);
    }
    list.hidden=!rows.size;
  };
}
