import { useEffect, useRef, useState } from "react";
import { History, Plus, X, Copy, Download } from "lucide-react";
import { listSnapshots, snapshot, limit, type Snapshot } from "./snapshots";
import { readResume, type Resume } from "./flow";

export function VersionHistory({
  docId,
  current,
  close,
  restore,
  download,
}: {
  docId: string;
  current: () => Resume;
  close: () => void;
  restore: (doc: Resume) => void;
  download: (doc: Resume) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [rows, setRows] = useState<Snapshot[]>([]);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState("");
  const item = rows.find((r) => r.id === selected) ?? rows[0];
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    let active = true;
    listSnapshots(docId)
      .then((list) => {
        if (active) setRows(list);
      })
      .catch(() => {
        if (active) setError("无法读取本地版本，请检查浏览器存储权限。");
      })
      .finally(() => {
        if (active) setBusy(false);
      });
    return () => {
      active = false;
      el.close();
    };
  }, [docId]);
  async function create() {
    setBusy(true);
    setError("");
    try {
      setRows(await snapshot(docId, current(), "手动"));
      setSelected("");
    } catch {
      setError("快照未保存，请检查浏览器存储空间或下载备份。");
    } finally {
      setBusy(false);
    }
  }
  return (
    <dialog
      className="versions"
      ref={dialog}
      aria-label="历史版本"
      onCancel={close}
      onClick={(e) => {
        if (e.target === dialog.current) close();
      }}
    >
      <div>
        <header>
          <History size={19} />
          <h2>历史版本</h2>
          <button onClick={close} aria-label="关闭历史版本">
            <X size={18} />
          </button>
        </header>
        <div className="version-intro">
          <p>
            每份简历最多保留 {limit} 个版本。编辑时每隔至少 5
            分钟自动保留一次修改前的内容。仅存于当前浏览器。
          </p>
          <button onClick={create} disabled={busy}>
            <Plus size={15} />
            保存快照
          </button>
        </div>
        {error && <p role="alert">{error}</p>}
        {!item ? (
          <p className="version-empty">
            {busy ? "正在读取…" : "还没有历史版本。先存一份快照，改完就能回来看了。"}
          </p>
        ) : (
          <div className="version-grid">
            <nav aria-label="版本列表">
              {rows.map((r) => (
                <button
                  key={r.id}
                  aria-pressed={r === item}
                  onClick={() => setSelected(r.id)}
                >
                  <strong>{r.kind}</strong>
                  <time>
                    {new Date(r.time).toLocaleString("zh-CN", {
                      hour12: false,
                    })}
                  </time>
                </button>
              ))}
            </nav>
            <section>
              <h3>{item.doc.name}</h3>
              <small>
                文字预览 · {item.doc.lines.filter((l) => l.text).length} 行 ·{" "}
                {item.doc.pictures.length} 张图片
              </small>
              <div className="version-text" key={item.id}>
                {item.doc.lines
                  .filter((l) => l.text)
                  .map((l) => (
                    <p key={l.id} data-kind={l.kind}>
                      {l.text
                        .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
                        .replace(/\*\*([^*]+)\*\*/g, "$1")}
                    </p>
                  ))}
              </div>
              <footer>
                <button onClick={() => download(item.doc)}>
                  <Download size={14} />
                  下载备份
                </button>
                <button
                  className="primary"
                  onClick={() => {
                    try {
                      restore(readResume(item.doc));
                    } catch {
                      setError("这个版本无法读取，请先下载备份。");
                    }
                  }}
                >
                  <Copy size={14} />
                  恢复为新副本
                </button>
              </footer>
            </section>
          </div>
        )}
      </div>
    </dialog>
  );
}
