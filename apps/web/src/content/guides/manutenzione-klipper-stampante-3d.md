Klipper è un firmware molto flessibile, ma non sostituisce la manutenzione. Prima si sistema la meccanica, poi si calibrano i parametri. Al contrario si finisce per nascondere un difetto.

## Dopo ogni stampa

- Pulisci il piano secondo le istruzioni del produttore.
- Togli i residui dall'ugello caldo, facendo attenzione alle scottature.
- Controlla che non ci siano pezzi di filamento su guide e ventole.

## Ogni mese, o più spesso se stampi molto

- Verifica tensione e usura delle cinghie.
- Controlla viti, pulegge e connettori, a macchina spenta e scollegata.
- Pulisci e lubrifica le guide con il prodotto indicato dal costruttore.
- Ascolta le ventole: un rumore nuovo è un avviso.

## Calibrazioni, in ordine

1. **Temperatura.** `PID_CALIBRATE` serve quando cambi riscaldatore, sensore, ugello o ventilazione, oppure se la temperatura oscilla.
2. **Primo strato.** Con una sonda, `PROBE_CALIBRATE` imposta la distanza dell'ugello.
3. **Quantità di materiale.** Verifica che l'estrusore spinga i millimetri richiesti.
4. **Pressure advance.** Migliora gli angoli. Va regolato per ogni tipo di filamento.
5. **Input shaping.** Riduce gli echi sulla superficie. Ripetilo se cambi testina, cinghie o appoggio della macchina.

Dopo una calibrazione, `SAVE_CONFIG` salva i valori e riavvia il firmware: non usarlo durante una stampa.

## Prima di aggiornare

1. Aspetta la fine delle stampe.
2. Copia tutta la cartella di configurazione su un altro dispositivo.
3. Leggi le modifiche nella documentazione ufficiale, soprattutto quelle alla configurazione.
4. Dopo l'aggiornamento verifica temperature, finecorsa e movimento degli assi prima di stampare.

Non è obbligatorio aggiornare il giorno in cui esce una novità. Se la macchina lavora bene, puoi aspettare.

## Sicurezza

Non aumentare i limiti di temperatura per far sparire un errore. Le protezioni termiche servono a evitare incendi. Se intervengono, cerca la causa: sensore allentato, cavo rovinato o riscaldatore difettoso.

La macchina è a posto ma la stampa no? Guarda i [problemi più comuni](/blog/problemi-stampa-3d).
