import {
  AccsDefaultParams,
  AccsEVMParams,
  AuthSig,
} from '@lit-protocol/types';

declare global {
  interface Window {
    LitJsSdk: any;
  }
}

class LitService {
  private static instance: LitService;
  private litNodeClient: any;
  private authSig?: AuthSig;

  private constructor() {}

  public static getInstance(): LitService {
    if (!LitService.instance) {
      LitService.instance = new LitService();
    }
    return LitService.instance;
  }

  public async init() {
    this.litNodeClient = new window.LitJsSdk.LitNodeClient({
      litNetwork: 'cayenne',
    });
    await this.litNodeClient.connect();
    console.log('Connected to Lit Protocol');
  }

  public async getAuthSig(): Promise<AuthSig> {
    if (this.authSig) {
      return this.authSig;
    }

    this.authSig = await window.LitJsSdk.checkAndSignAuthMessage({
      chain: 'ethereum',
    });

    return this.authSig as AuthSig;
  }

  public createAccessControlConditions(
    addresses: string[]
  ): (AccsEVMParams | AccsDefaultParams)[] {
    const accessControlConditions = [
      ...addresses.map((address) => ({
        contractAddress: '',
        standardContractType: '',
        chain: 'ethereum',
        method: '',
        parameters: [':userAddress'],
        returnValueTest: {
          comparator: '=',
          value: address,
        },
      })),
    ];

    return accessControlConditions;
  }

  public async encrypt(
    message: string,
    accessControlConditions: (AccsEVMParams | AccsDefaultParams)[]
  ): Promise<{ encryptedString: string; symmetricKey: Uint8Array }> {
    const authSig = await this.getAuthSig();
    const { encryptedString, symmetricKey } = await window.LitJsSdk.encryptString(
      message
    );
    await this.litNodeClient.saveEncryptionKey({
      accessControlConditions,
      symmetricKey,
      authSig,
      chain: 'ethereum',
    });
    return { encryptedString, symmetricKey };
  }

  public async decrypt(
    encryptedString: string,
    accessControlConditions: (AccsEVMParams | AccsDefaultParams)[]
  ): Promise<string> {
    const authSig = await this.getAuthSig();
    const symmetricKey = await this.litNodeClient.getEncryptionKey({
      accessControlConditions,
      toDecrypt: window.LitJsSdk.uint8arrayFromString(encryptedString, 'base64'),
      authSig,
      chain: 'ethereum',
    });
    const decryptedString = await window.LitJsSdk.decryptString(
      window.LitJsSdk.uint8arrayFromString(encryptedString, 'base64'),
      symmetricKey
    );
    return decryptedString;
  }
}

export default LitService;
