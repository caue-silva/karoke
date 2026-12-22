import { NO_SCORE_PHRASE, phraseFor } from "@/config/score";
import { songLabel, type QueueRow } from "@/lib/party/types";

/** Tela da nota, entre uma música e outra. */
export function ScoreScreen({
  item,
  calculating,
  upNext,
  countdown,
  onNext,
}: {
  item: QueueRow;
  calculating: boolean;
  upNext: QueueRow | undefined;
  countdown: number;
  onNext: () => void;
}) {
  return (
    <section className="tv-between-main tv-score">
      <h1>{item.singer_name}</h1>
      <p>{songLabel(item)}</p>
      <div role="status">
        {calculating ? (
          <p className="tv-score-text">Calculando a nota...</p>
        ) : item.score == null ? (
          <p className="tv-score-text">{NO_SCORE_PHRASE}</p>
        ) : (
          <>
            <p className="tv-score-number">{item.score}</p>
            <p className="tv-score-text">{phraseFor(item.score)}</p>
          </>
        )}
      </div>
      {!calculating &&
        (upNext ? (
          <>
            <p>
              Próximo: <strong className="hl">{upNext.singer_name}</strong>, em {countdown} segundos
            </p>
            <div className="tv-narrow">
              <button type="button" className="btn btn-secondary" onClick={onNext}>
                Começar agora
              </button>
            </div>
          </>
        ) : (
          <p>Escolha a próxima música pelo celular!</p>
        ))}
    </section>
  );
}
