// A stand-in for the Mac and Windows apps, used only when Tide's page is opened in a plain browser (a preview):
// sample music, a pretend player and a pretend search. The apps never load it.
window.TideDev = {
  native(emit) {
    const art = (seed, a, b) => 'data:image/svg+xml;utf8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="300" height="300" fill="url(#g)"/><circle cx="${80 + (seed * 37) % 140}" cy="${90 + (seed * 53) % 120}" r="${50 + (seed * 13) % 60}" fill="rgba(255,255,255,0.18)"/><path d="M0 ${200 + (seed % 5) * 10} Q 150 ${150 + (seed % 7) * 12} 300 ${210 + (seed % 3) * 10} V300 H0Z" fill="rgba(0,0,0,0.28)"/></svg>`);
    const pal = [['#c96f4a', '#2b1611'], ['#5f7f9a', '#11161c'], ['#b8a46a', '#221d11'], ['#7a5a9a', '#150f1d'], ['#4f8f74', '#0e1b15'], ['#a14d5f', '#1d0d12'], ['#8a8a84', '#141414'], ['#3f6fa8', '#0d1522'], ['#c9b8a0', '#2a241c'], ['#6a9a3f', '#141d0c']];
    const artists = ['Frank Ocean', 'Tame Impala', 'SZA', 'The Weeknd', 'Mitski', 'Daniel Caesar', 'Steve Lacy', 'Radiohead'];
    const songs = [['Pink + White', 'Frank Ocean', 'Blonde', 184], ['Nights', 'Frank Ocean', 'Blonde', 307], ['Ivy', 'Frank Ocean', 'Blonde', 249], ['The Less I Know the Better', 'Tame Impala', 'Currents', 216], ['Let It Happen', 'Tame Impala', 'Currents', 467], ['Borderline', 'Tame Impala', 'The Slow Rush', 237], ['Good Days', 'SZA', 'Good Days', 279], ['Kill Bill', 'SZA', 'SOS', 153], ['Snooze', 'SZA', 'SOS', 201], ['Blinding Lights', 'The Weeknd', 'After Hours', 200], ['Save Your Tears', 'The Weeknd', 'After Hours', 215], ['My Love Mine All Mine', 'Mitski', 'The Land Is Inhospitable', 137], ['Nobody', 'Mitski', 'Be the Cowboy', 193], ['Best Part', 'Daniel Caesar, H.E.R.', 'Freudian', 209], ['Get You', 'Daniel Caesar, Kali Uchis', 'Freudian', 278], ['Bad Habit', 'Steve Lacy', 'Gemini Rights', 232], ['Dark Red', 'Steve Lacy', 'Dark Red', 173], ['Weird Fishes', 'Radiohead', 'In Rainbows', 318], ['No Surprises', 'Radiohead', 'OK Computer', 229], ['Reckoner', 'Radiohead', 'In Rainbows', 290]];
    const track = (s, i) => ({ title: s[0], artist: s[1], album: s[2], duration: s[3], art: art(i + 3, ...pal[i % pal.length]), spotifyId: 'x' + i, year: String(2016 + (i % 7)) });
    const all = songs.map(track);
    const data = {
      liked: [{ title: 'No Cover Test', artist: 'Mystery Artist', album: '', art: '', duration: 180, spotifyId: 'nc' }, ...all.filter((_, i) => i % 2 === 0)],
      playlists: [
        { id: 'sp:1', spotifyId: '1', name: 'late drives', owner: 'Swastik', about: 'windows down, 2am, nowhere to be', synced: Date.now() - 1800_000, art: '', tracks: all.filter((_, i) => i % 3 === 0) },
        { id: 'sp:2', spotifyId: '2', name: 'focus', owner: 'Swastik', art: art(91, '#2a2a2a', '#0a0a0a'), tracks: all.slice(4, 14) },
        { id: 'sp:3', spotifyId: '3', name: 'Sunday', owner: 'Swastik', art: art(17, '#d9c7a6', '#3a2f22'), tracks: all.slice(9, 18) },
      ],
      history: all.slice(0, 12).map((t, i) => ({ t, at: Date.now() - i * 3600_000 })).concat(all.slice(0, 4).map((t, i) => ({ t, at: Date.now() - (20 + i) * 3600_000 }))),
      taste: { artists: artists.map((name, i) => ({ name, image: art(i * 7 + 1, ...pal[(i + 4) % pal.length]), genres: [['r&b', 'neo soul'], ['psychedelic rock', 'indie'], ['r&b', 'pop'], ['pop', 'r&b'], ['indie', 'art pop'], ['r&b', 'neo soul'], ['r&b', 'indie'], ['art rock', 'indie']][i], rank: i + 1, followers: [9100000, 6400000, 12800000, 71000000, 3200000, 8700000, 5100000, 9900000][i] })), tracks: all.slice().reverse(), genres: ['r&b', 'indie', 'neo soul', 'pop', 'psychedelic rock', 'art pop', 'art rock', 'alternative', 'bedroom pop'], recent: [], updated: Date.now() },
      spotify: { clientId: 'abc', access: 'x', refresh: 'y', expires: Date.now() + 3600_000, user: { name: 'Swastik Roy', product: 'premium' }, lastSync: Date.now() - 1800_000, report: [{part:'Your account',ok:true},{part:'Top artists',ok:true},{part:'Top songs',ok:true},{part:'Liked songs',ok:true},{part:'Playlists',ok:true}] },
      resolved: {}, settings: { fastAds: true, forma: true, volume: 0.7, panel: true },
    };
    const player = { playing: false, position: 0, duration: 0, at: Date.now(), video: '', ended: 0 };
    const push = () => emit('player', { title: '', artist: '', playing: player.playing, position: player.position + (player.playing ? (Date.now() - player.at) / 1000 : 0), duration: player.duration, ad: false, video: player.video, ended: player.ended });
    const lrc = '[00:00.50]Your lips, my lips, apocalypse\n[00:04.20]Go and sneak us through the rivers\n[00:08.10]Flood is rising up on your knees\n[00:12.00]Oh, please\n[00:15.40]Come out and haunt me\n[00:19.00]I know you want me\n[00:22.60]Come out and haunt me\n[00:27.00]Sharing all your secrets with each other\n[00:31.30]Since you were little girls';
    return {
      platform: 'web',
      async call(cmd, args) {
        if (cmd === 'boot') return { data: JSON.stringify(data), version: 'preview', formaClientId: '' };
        if (cmd === 'resolve') { const id = 'vid' + Math.abs([...args.q].reduce((a, c) => a * 31 + c.charCodeAt(0) | 0, 7)); if (!args.all) return id; const t = args.q; return [{ videoId: 'cover1', title: t.split(' ').slice(0, 3).join(' ') + ' (slowed + reverb)', artist: 'Some Channel', duration: 240 }, { videoId: 'karaoke', title: t + ' (Karaoke)', artist: 'Sing King', duration: 200 }, { videoId: id, title: (window.__want || t), artist: window.__wantBy || '', duration: 0 }]; }
        if (cmd === 'play') { player.video = args.videoId; player.position = 0; player.duration = 200; player.at = Date.now(); player.playing = true; setTimeout(push, 300); return true; }
        if (cmd === 'discord') { (window.__dc = window.__dc || []).push(args); return 'ok'; }
        if (cmd === 'radio') { await new Promise((r) => setTimeout(r, 80)); const n = [...String(args.videoId)].reduce((a, c) => a + c.charCodeAt(0), 0); return Array.from({ length: 50 }, (_, i) => ({ id: 'r' + n + '_' + i, title: 'Song ' + n + '-' + i, artist: ['Ann', 'Bob', 'Cy', 'Dee', 'Eve', 'Flo'][(i * 7 + n) % 6], art: '' })); }
        if (cmd === 'toggle') { player.position += player.playing ? (Date.now() - player.at) / 1000 : 0; player.at = Date.now(); player.playing = !player.playing; setTimeout(push, 100); return true; }
        if (cmd === 'seek') { player.position = args.t; player.at = Date.now(); setTimeout(push, 50); return true; }
        if (cmd === 'search') { await new Promise((r) => setTimeout(r, 300)); return all.filter((t) => (t.title + t.artist).toLowerCase().includes(String(args.q).toLowerCase().split(' ')[0])).concat(all.slice(0, 8)).map((t, i) => ({ ...t, videoId: 'v' + i })); }
        if (cmd === 'fetch') { if (args.url.includes('lrclib')) {
            // A catalogue like the real one: the song itself, a live take, a same-named song by someone else, a cut of another length.
            const u = new URL(args.url), tn = u.searchParams.get('track_name'), an = u.searchParams.get('artist_name');
            if (tn) window.__ly = { tn, an: an || (window.__ly && window.__ly.tn === tn ? window.__ly.an : '') };
            const me = window.__ly || { tn: 'Song', an: 'Artist' }, d = (window.__lyDur || 200);
            const plain = lrc.split('\n').map((l) => l.replace(/^\[[^\]]*\]/, '').trim()).join('\n');
            const all = [
              { id: 11, trackName: me.tn + ' (Live at Wembley)', artistName: me.an, albumName: 'Live', duration: d + 1, syncedLyrics: '[00:01.00]LIVE VERSION', plainLyrics: 'LIVE VERSION' },
              { id: 12, trackName: me.tn, artistName: 'Somebody Else', albumName: 'Other', duration: d + 40, syncedLyrics: '[00:01.00]WRONG ARTIST', plainLyrics: 'WRONG ARTIST' },
              { id: 13, trackName: me.tn, artistName: me.an, albumName: 'Extended', duration: d + 30, syncedLyrics: '[00:01.00]LONG CUT', plainLyrics: 'LONG CUT' },
              { id: 14, trackName: me.tn, artistName: me.an, albumName: 'Album', duration: d, syncedLyrics: lrc, plainLyrics: plain },
            ];
            const one = u.pathname.match(/\/api\/get\/(\d+)/);
            if (one) { const r = all.find((x) => x.id === +one[1]); return r ? { status: 200, body: JSON.stringify(r) } : { status: 404, body: '{}' }; }
            if (u.pathname.endsWith('/api/get')) return { status: 404, body: '{}' };
            return { status: 200, body: JSON.stringify(all) };
          } if (args.url.includes('itunes')) return { status: 200, body: JSON.stringify({ results: [{ artworkUrl100: art(42, '#4f8f74', '#0e1b15').replace('300 300','100 100') }] }) }; return { status: 404, body: '' }; }
        return true;
      },
    };
  },
};
