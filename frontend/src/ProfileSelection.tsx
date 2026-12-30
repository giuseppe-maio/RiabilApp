import { Button } from "./ui/Controls";
import { Icon } from "./ui/Icon";
import { Feedback } from "./ui/Feedback";

const profiles = [
  {
    subject: "domicilio.demo",
    title: "Studio domiciliare",
    description: "Organizza le visite a domicilio, gli spostamenti e gli incassi dello studio.",
    action: "Entra nello studio",
  },
  {
    subject: "centro.demo",
    title: "Centro riabilitativo",
    description: "Coordina terapisti, stanze e macchinari. Gestisci i gruppi di posturale e i recuperi.",
    action: "Entra nel centro",
  },
];

function Place({ center }: { center: boolean }) {
  return (
    <svg
      className="place"
      aria-hidden="true"
      viewBox="0 0 360 124"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      <circle cx={center ? 235 : 120} cy="53" r="37" fill="var(--sky)" stroke="none" />
      <path d="M25 108H335 M44 115H118 M263 115H308 M65 42H99 M278 28H296 M284 34H303" />
      {[77, 272].map((x) => (
        <g key={x} transform={"translate(" + x + ",0)"}>
          <rect x="-13" width="26" y="52" height="45" rx="13" fill="var(--sky)" />
          <path d="M0 108V74M0 89L7 82" />
        </g>
      ))}
      {center ? (
        <g fill="var(--paper)">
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
        <g fill="var(--paper)">
          <path d="M130 108V61L178 22L228 61V108Z M202 36V23H215V47" />
          <path d="M118 66L178 16L240 66L235 72L178 26L123 72Z" fill="var(--sky)" />
          <path d="M168 108V74H190V108 M141 74H157V90H141Z M202 74H218V90H202Z" fill="var(--sky)" />
          <circle cx="179" cy="51" r="9" />
          <path d="M184 90V92 M170 51H188M179 42V60" />
        </g>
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
        {profiles.map((profile, i) => (
          <form className="profile" key={profile.subject} action="/login" method="post">
            <Place center={i === 1} />
            <h2>{profile.title}</h2>
            <p>{profile.description}</p>
            <input type="hidden" name="_csrf" value={csrf} />
            <input type="hidden" name="username" value={profile.subject} />
            <input type="hidden" name="password" value="demo" />
            <Button type="submit" variant="primary">
              {profile.action}
              <Icon name="next" />
            </Button>
          </form>
        ))}
      </div>
    </main>
  );
}
