/* data.js — サイトのデータファイルの読み込み（GitHub の最新を取得して JS データとして解釈する） */
(function () {
  'use strict';
  const YQ = window.YQ;

  YQ.PATHS = {
    works: 'works.js',
    guideline: 'guideline-data.js',
    contact: 'contact-data.js',
    urls: 'URLs.js',
    log: 'Log.js'
  };
  YQ.VARS = { works: 'WORKS', guideline: 'GUIDELINE_CONTENT', contact: 'CONTACT_CONTENT', urls: 'URL_ITEMS', log: 'LOG_ITEMS' };

  /** key: works | guideline | contact | urls | log → { sha, header, value } */
  YQ.data = {
    async load(key) {
      const path = YQ.PATHS[key], name = YQ.VARS[key];
      const f = await YQ.gh.getFile(path);
      let value;
      try { value = await YQ.parse.evaluate(f.text, name); }
      catch (e) { throw new Error(path + ' を読み取れませんでした: ' + e.message); }
      if (value == null) throw new Error(path + ' に ' + name + ' が見つかりません');
      const parts = Serialize.splitConst(f.text, name);
      return { sha: f.sha, header: parts.header, footer: parts.footer, value };
    },

    /** 画像フォルダのファイル名（小文字）の集合 */
    async imageNames() {
      const list = await YQ.gh.listDir('images');
      return new Set(list.map(x => x.name.toLowerCase()));
    },

    /** 他と重ならない画像ファイル名を作る（taken は小文字の Set。作った名前を追加する） */
    uniqueImageName(base, ext, taken) {
      let name = base + '.' + ext, n = 2;
      while (taken.has(name.toLowerCase())) name = base + '_' + (n++) + '.' + ext;
      taken.add(name.toLowerCase());
      return name;
    },

    /** 新しい作品を、同じ年のグループの先頭（なければ年の順に合う位置）へ入れる */
    insertWork(works, work) {
      const y = Number(work.year);
      let idx = works.findIndex(w => Number(w.year) <= y);
      if (idx < 0) idx = works.length;
      works.splice(idx, 0, work);
      return works;
    }
  };
})();
