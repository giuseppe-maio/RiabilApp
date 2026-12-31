import { profileTitles } from "./navigation";
import { Button } from "./ui/Controls";
import { Icon } from "./ui/Icon";
import { Feedback } from "./ui/Feedback";

const profiles = [
  {
    subject: "domicilio.demo",
    profile: "SOLE_PRACTITIONER",
    description: "Organizza le visite a domicilio, pianifica gli spostamenti e registra gli incassi.",
    action: "Entra come professionista",
  },
  {
    subject: "centro.demo",
    profile: "CENTER",
    description: "Coordina terapisti, stanze e macchinari. Gestisci i gruppi di posturale e i recuperi.",
    action: "Entra nello studio medico",
  },
] as const;

function Practitioner() {
  return (
    <g fill="var(--paper)">
      <circle cx="180" cy="61" r="51" fill="var(--sky)" stroke="none" />
      <g fill="currentColor">
        <circle cx="190" cy="18" r="11" />
        <path d="M155 51V40a25 24 0 0 1 50 0v11c0 12-10 18-25 18s-25-6-25-18Z" />
      </g>
      <path d="M171 59v10l-17 6q-15 5-17 19l-2 14h90l-2-14q-2-14-17-19l-17-6V59" />
      <path d="M161 44q13-2 20-14 5 10 18 14v4c0 10-10 19-19 19s-19-9-19-19Z" />
      <path d="M172 47v2m16-2v2m-12 8q4 3 8 0" fill="none" />
      <path d="m171 69 9 10 9-10 6 2-15 17-15-17Z" fill="var(--sky)" />
      <path d="M154 96v12m52-12v12" />
      <path d="M194 89v10m-5-5h10" stroke="var(--link)" strokeWidth="4" />
    </g>
  );
}

function ProfileIllustration({ center }: { center: boolean }) {
  return (
    <svg
      className="profile-illustration"
      aria-hidden="true"
      viewBox="0 0 360 124"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      {center && <circle cx="235" cy="53" r="37" fill="var(--sky)" stroke="none" />}
      <path d="M25 108H335 M44 115H118 M263 115H308 M65 42H99 M278 28H296 M284 34H303" />
      {center ? (
        <g fill="var(--paper)">
          {[77, 272].map((x) => (
            <g key={x} transform={"translate(" + x + ",0)"}>
              <rect x="-13" width="26" y="52" height="45" rx="13" fill="var(--sky)" />
              <path d="M0 108V74M0 89L7 82" />
            </g>
          ))}
          <path d="M101 108V57H251V108Z" />
          <path d="M143 108V21H209V108Z" />
          <path d="M136 21H216V27H136Z M153 108V83H199V108 M176 83V108 M150 82H202" fill="var(--sky)" />
          <path stroke="var(--link)" strokeWidth="6" d="M176 37V53 M168 45H184" />
          {[111, 156, 182, 221].map((x) => (
            <rect key={x} x={x} y="65" width="16" height="10" fill="var(--sky)" />
          ))}
          <path d="M111 86H127V96H111Z M221 86H237V96H221Z" fill="var(--sky)" />
        </g>
      ) : (
        <Practitioner />
      )}
    </svg>
  );
}

export function ProfileSelection({ csrf }: { csrf: string }) {
  return (
    <main className="welcome">
      <h1>Scegli il profilo demo</h1>
      <p>Entra nell’area di lavoro con un’identità simulata.</p>
      {new URLSearchParams(location.search).has("accesso") && (
        <Feedback error="Accesso fallito. Seleziona di nuovo il profilo." />
      )}
      <div className="profiles">
        {profiles.map(({ subject, profile, description, action }) => (
          <form className="profile" key={subject} action="/login" method="post">
            <ProfileIllustration center={profile === "CENTER"} />
            <h2>{profileTitles[profile]}</h2>
            <p>{description}</p>
            <input type="hidden" name="_csrf" value={csrf} />
            <input type="hidden" name="username" value={subject} />
            <input type="hidden" name="password" value="demo" />
            <Button type="submit" variant="primary">
              {action}
              <Icon name="next" />
            </Button>
          </form>
        ))}
      </div>
    </main>
  );
}
