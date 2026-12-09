import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Panel } from "../components/Panel";
import { api, type GuildSummary } from "../lib/api";
import { beginLogin, getSession } from "../lib/auth";
import { DISCORD_CLIENT_ID } from "../lib/config";

const PARTY_GUILD_ID = "1580307712523108485";

export function Servers() {
  const navigate = useNavigate();
  const [guild, setGuild] = useState<GuildSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const session = getSession();

  useEffect(() => {
    if (!session) {
      navigate("/", { replace: true });
      return;
    }

    api.guilds()
      .then((r) => {
        const partyGuild = r.guilds.find((g) => g.id === PARTY_GUILD_ID);
        setGuild(partyGuild ?? null);
      })
      .catch((e) => {
        if (e?.status === 401) {
          beginLogin();
          return;
        }
        setError(String(e?.message ?? e));
      })
      .finally(() => setLoading(false));
  }, [navigate, session]);

  const installUrl =
    `https://discord.com/oauth2/authorize?client_id=${DISCORD_CLIENT_ID}&permissions=268437504&scope=bot&guild_id=${PARTY_GUILD_ID}&disable_guild_select=true`;

  return (
    <section dir="rtl" lang="ar" className="mx-auto w-full max-w-4xl px-4 py-10 sm:px-6 sm:py-14">
      <div>
        <div className="label text-accent">إدارة الحزب</div>

        <h1 className="mt-2 bracket-heading text-xl sm:text-2xl text-text">
          لوحة تحكم الحزب
        </h1>

        <p className="mt-3 text-sm text-text-muted">
          إدارة عضوية الحزب وربط حسابات WarEra بأعضاء سيرفر Discord.
        </p>

        {session && (
          <div className="mt-3 label">
            تم تسجيل الدخول باسم: {session.payload.username}
          </div>
        )}
      </div>

      {error && (
        <div className="mt-6">
          <Panel>
            <div className="label text-loss">تعذر تحميل بيانات السيرفر</div>
            <p className="mt-2 text-sm text-text">{error}</p>
          </Panel>
        </div>
      )}

      {loading && !error && (
        <div className="mt-8 label">جارٍ تحميل البيانات...</div>
      )}

      {!loading && !error && !guild && (
        <div className="mt-6">
          <Panel title="سيرفر الحزب غير متاح">
            <p className="text-sm text-text-muted">
              لم يظهر سيرفر الحزب في قائمة السيرفرات التي تملك صلاحية إدارتها.
              تأكد من أنك تملك صلاحية Administrator وأن البوت موجود في السيرفر.
            </p>

            <a
              href={installUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-4 inline-block rounded border border-accent bg-accent/10 px-4 py-2 text-sm text-accent hover:bg-accent/20"
            >
              إضافة البوت إلى سيرفر الحزب
            </a>
          </Panel>
        </div>
      )}

      {guild && (
        <div className="mt-8">
          <Panel title="سيرفر الحزب">
            <div className="flex items-center gap-3">
              {guild.icon ? (
                <img
                  src={`https://cdn.discordapp.com/icons/${guild.id}/${guild.icon}.png?size=128`}
                  alt=""
                  className="h-14 w-14 rounded-lg border border-border"
                />
              ) : (
                <div className="flex h-14 w-14 items-center justify-center rounded-lg border border-border bg-bg text-xl font-semibold text-accent">
                  {guild.name.slice(0, 1)}
                </div>
              )}

              <div className="min-w-0 flex-1">
                <div className="truncate text-base font-medium text-text">
                  {guild.name}
                </div>
                <div className="mt-1 font-mono text-[10px] text-text-faint">
                  {guild.id}
                </div>
                <div className="mt-2 text-xs text-text-muted">
                  {guild.botInstalled ? "البوت متصل بالسيرفر" : "البوت غير مثبت"}
                </div>
              </div>
            </div>

            <div className="mt-6">
              {guild.botInstalled ? (
                <Link
                  to={`/servers/${guild.id}`}
                  className="inline-block rounded border border-accent bg-accent/10 px-5 py-2 text-sm text-accent hover:bg-accent/20"
                >
                  فتح لوحة إدارة الحزب ←
                </Link>
              ) : (
                <a
                  href={installUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-block rounded border border-accent bg-accent/10 px-5 py-2 text-sm text-accent hover:bg-accent/20"
                >
                  تثبيت البوت في السيرفر
                </a>
              )}
            </div>
          </Panel>
        </div>
      )}
    </section>
  );
}
