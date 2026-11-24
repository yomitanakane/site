/**
 * contact-data.js — CONTACT ページの文章データ
 *
 * 更新ツール（https://yomitanakane.com/admin/）の「CONTACT」タブから、画面上で編集できます。
 * 手で編集するときの書き方:
 *   ・文章中の **この形** は太字、\n は改行になります。
 *   ・topRows / profileRows の link に URL（メールは mailto:...）を書くと、その文字がリンクになります。
 */
const CONTACT_CONTENT = {
  topRows: [
    { label: "E-mail", value: "akaneyomitan@gmail.com", link: "mailto:akaneyomitan@gmail.com" },
    { label: "Discord ID", value: "yomitanakane" },
  ],
  discordNote: "XのDMは通知が届かない場合が多いのでご遠慮ください。",
  infoAccordion: [
    {
      title: "YouTubeの字幕を提供していただける方へ",
      body: "上記連絡先までファイルをご送付いただけますと幸いです。字幕内に翻訳者のクレジットを入れるようお願いします。\n最近は概要欄のフォルダにsrtファイル等同梱するようにしておりますので、良ければご活用ください。",
    },
    { title: "二次創作や二次利用について", body: "GUIDELINEページをご確認ください。" },
    {
      title: "楽曲配信や著作権管理のお誘いについて",
      body: "現在TuneCoreJapan様にて一元管理しているため、基本的に辞退させていただいております。\nカラオケ配信に関しましては是非ご相談いただけますと幸いです。",
    },
  ],
  profileRows: [
    { label: "Profile", value: "読谷あかね / Yomitan Akane" },
    { label: "", value: "2021年から漫画描きとしての活動を開始。", profileLine: true },
    { label: "", value: "自主制作『泉』を機に映像制作業を開始し、2023年に株式会社一二三に所属。", profileLine: true },
    { label: "", value: "同年に『散り散り』を投稿、合成音声楽曲の制作を趣味で行う。", profileLine: true },
    { label: "", value: "2025年に作家のえいりな刃物と結婚、また株式会社一二三を退所。", profileLine: true },
    { label: "", value: "現在はフリーランスとして、映像制作・楽曲制作・イラスト制作・DJ出演などの活動をしています。", profileLine: true },
  ],
};
