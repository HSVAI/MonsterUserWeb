mergeInto(LibraryManager.library, {
 MonsterEvent: function(ptr) { window.parent.postMessage({source:'monster-run', payload:JSON.parse(UTF8ToString(ptr))}, window.location.origin); }
});
