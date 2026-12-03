// The lab was called The Council; its browser storage keys began with "council-". Copy each one, once, to its
// "intuition-" name (keeping a newer value if one is already there) and remove the old key, so every device keeps its
// saved tokens, keys and settings. This runs before every other script on the page.
(()=>{for(const store of ['localStorage','sessionStorage']){try{const s=window[store];
 for(let i=s.length-1;i>=0;i--){const k=s.key(i);if(!k||!k.startsWith('council-'))continue;const n='intuition-'+k.slice(8);if(s.getItem(n)===null)s.setItem(n,s.getItem(k));s.removeItem(k);}}catch{}}})();
