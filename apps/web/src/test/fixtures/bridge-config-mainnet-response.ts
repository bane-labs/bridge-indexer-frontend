/**
 * The backend's complete mainnet GET /bridges/config response, copied unchanged from
 * bridge-indexer-backend 4c98ac2 (PR #64), docs/fixtures/bridge-config-mainnet-response.json.
 */
export const bridgeConfigMainnetResponse = {
  api_version: "v1",
  refresh_interval_seconds: 300,
  chains: {
    neo_n3: {
      last_attempt_at: "2026-12-02T10:01:00Z",
      last_complete_success_at: "2026-12-02T10:01:00Z",
      as_of: {
        chain: "neo_n3",
        height: 15383750,
        height_kind: "at_least",
      },
    },
    neo_x: {
      last_attempt_at: "2026-12-02T10:02:00Z",
      last_complete_success_at: "2026-12-02T10:02:00Z",
      as_of: {
        chain: "neo_x",
        height: 8476172,
        height_kind: "block",
      },
    },
  },
  native: {
    neo_n3: {
      contract: "0xbb19cfc864b73159277e1fd39694b3fd5fc613d2",
      read: {
        status: "fresh",
        last_attempt_at: "2026-12-02T10:01:00Z",
        last_success_at: "2026-12-02T10:01:00Z",
        as_of: {
          chain: "neo_n3",
          height: 15383750,
          height_kind: "at_least",
        },
      },
      config: {
        deposit_fee: {
          raw: "1000000",
          asset: {
            chain: "neo_n3",
            kind: "nep17",
            contract: "0xd2a4cff31913016155e38e474a2c06d08be276cf",
            symbol: "GAS",
          },
          decimals: 8,
        },
        min_deposit: {
          raw: "10000000",
          asset: {
            chain: "neo_n3",
            kind: "nep17",
            contract: "0xd2a4cff31913016155e38e474a2c06d08be276cf",
            symbol: "GAS",
          },
          decimals: 8,
        },
        max_deposit: {
          raw: "1000000000000",
          asset: {
            chain: "neo_n3",
            kind: "nep17",
            contract: "0xd2a4cff31913016155e38e474a2c06d08be276cf",
            symbol: "GAS",
          },
          decimals: 8,
        },
        max_total_deposited: {
          raw: "40000000000000",
          asset: {
            chain: "neo_n3",
            kind: "nep17",
            contract: "0xd2a4cff31913016155e38e474a2c06d08be276cf",
            symbol: "GAS",
          },
          decimals: 8,
        },
        max_withdrawals_per_batch: 100,
        native_token: "0xd2a4cff31913016155e38e474a2c06d08be276cf", // gitleaks:allow (public contract)
        decimal_scaling_exponent: 0,
      },
      contract_state: {
        paused: false,
        total_deposited: {
          raw: "14469311365594",
          asset: {
            chain: "neo_n3",
            kind: "nep17",
            contract: "0xd2a4cff31913016155e38e474a2c06d08be276cf",
            symbol: "GAS",
          },
          decimals: 8,
        },
        deposit_state: {
          nonce: 3029,
          root: "0x3f65e931cebbb62ca178fa6df73c774d775f86fcdaea5b7418b227ef189469ef",
        },
        withdrawal_state: {
          nonce: 2267,
          root: "0x479752405bf1c641f18d9efdf7457abd83e4f2309a08896522bc2a3cce45a2c3",
        },
      },
    },
    neo_x: {
      contract: "0x1212000000000000000000000000000000000004",
      read: {
        status: "fresh",
        last_attempt_at: "2026-12-02T10:02:00Z",
        last_success_at: "2026-12-02T10:02:00Z",
        as_of: {
          chain: "neo_x",
          height: 8476172,
          height_kind: "block",
        },
      },
      config: {
        withdrawal_fee: {
          raw: "30000000000000000",
          asset: {
            chain: "neo_x",
            kind: "native_coin",
            contract: null,
            symbol: "GAS",
          },
          decimals: 18,
        },
        min_withdrawal: {
          raw: "100000000000000000",
          asset: {
            chain: "neo_x",
            kind: "native_coin",
            contract: null,
            symbol: "GAS",
          },
          decimals: 18,
        },
        max_withdrawal: {
          raw: "100000000000000000000000",
          asset: {
            chain: "neo_x",
            kind: "native_coin",
            contract: null,
            symbol: "GAS",
          },
          decimals: 18,
        },
        max_deposits_per_batch: 100,
        decimal_scaling_exponent: 10,
      },
      contract_state: {
        paused: false,
        deposit_state: {
          nonce: 3029,
          root: "0x3f65e931cebbb62ca178fa6df73c774d775f86fcdaea5b7418b227ef189469ef",
        },
        withdrawal_state: {
          nonce: 2267,
          root: "0x479752405bf1c641f18d9efdf7457abd83e4f2309a08896522bc2a3cce45a2c3",
        },
      },
    },
  },
  message: {
    neo_n3: {
      contract: "0xde9cc59df7484ae2f2d2c1ce7a66dccbd5c8bd11",
      read: {
        status: "fresh",
        last_attempt_at: "2026-12-02T10:01:00Z",
        last_success_at: "2026-12-02T10:01:00Z",
        as_of: {
          chain: "neo_n3",
          height: 15383750,
          height_kind: "at_least",
        },
      },
      config: {
        sending_fee: {
          raw: "3500000",
          asset: {
            chain: "neo_n3",
            kind: "nep17",
            contract: "0xd2a4cff31913016155e38e474a2c06d08be276cf",
            symbol: "GAS",
          },
          decimals: 8,
        },
        max_message_size_bytes: 800,
        max_messages_per_batch: 10,
        execution_manager: "0x1c8a07253c148555bb22cfd514ef7f8777b0dfea",
        execution_window: {
          value: "1209600000",
          unit: "milliseconds",
        },
      },
      contract_state: {
        neo_to_evm_state: {
          nonce: 12,
          root: "0x2462a6e5b6fee1af70d96358e36eb868c5e181fa9ccd02440c179215b9feb55c",
        },
        evm_to_neo_state: {
          nonce: 15,
          root: "0xbd8a3be21d32d769c8f80e7f803166aa7c29bdfb72a315aabb3678869eb324f6",
        },
      },
    },
    neo_x: {
      contract: "0x1212000000000000000000000000000000000009",
      read: {
        status: "fresh",
        last_attempt_at: "2026-12-02T10:02:00Z",
        last_success_at: "2026-12-02T10:02:00Z",
        as_of: {
          chain: "neo_x",
          height: 8476172,
          height_kind: "block",
        },
      },
      config: {
        sending_fee: {
          raw: "35000000000000000",
          asset: {
            chain: "neo_x",
            kind: "native_coin",
            contract: null,
            symbol: "GAS",
          },
          decimals: 18,
        },
        max_message_size_bytes: 800,
        max_messages_per_batch: 10,
        execution_manager: "0x85776439bbE26A3B6F91baB0fb8Ef3fDc769f385",
        execution_window: {
          value: "604800",
          unit: "seconds",
        },
      },
      contract_state: {
        paused: false,
        sending_paused: false,
        executing_paused: false,
        neo_to_evm_state: {
          nonce: 12,
          root: "0x2462a6e5b6fee1af70d96358e36eb868c5e181fa9ccd02440c179215b9feb55c",
        },
        evm_to_neo_state: {
          nonce: 15,
          root: "0xbd8a3be21d32d769c8f80e7f803166aa7c29bdfb72a315aabb3678869eb324f6",
        },
      },
    },
  },
  token: {
    registries: {
      neo_n3: {
        contract: "0xbb19cfc864b73159277e1fd39694b3fd5fc613d2",
        read: {
          status: "fresh",
          last_attempt_at: "2026-12-02T10:01:00Z",
          last_success_at: "2026-12-02T10:01:00Z",
          as_of: {
            chain: "neo_n3",
            height: 15383750,
            height_kind: "at_least",
          },
        },
        discovery: "complete",
        tokens: [
          "0x57d1761945697a2257be76b756dcc9c19b512ff1",
          "0xef4073a0f2b305a38ec4050e4d3d28bc40ea63f5",
        ],
        bound: 64,
      },
      neo_x: {
        contract: "0x1212000000000000000000000000000000000004",
        read: {
          status: "fresh",
          last_attempt_at: "2026-12-02T10:02:00Z",
          last_success_at: "2026-12-02T10:02:00Z",
          as_of: {
            chain: "neo_x",
            height: 8476172,
            height_kind: "block",
          },
        },
        discovery: "complete",
        tokens: [
          "0xc28736dc83f4fd43d6fb832Fd93c3eE7bB26828f",
          "0xE816deE05cf6D0F2a57EB4C489241D8326B5d106",
        ],
        bound: 64,
      },
    },
    pairs: [
      {
        neo_n3_token: "0x57d1761945697a2257be76b756dcc9c19b512ff1", // gitleaks:allow (public contract)
        neo_x_token: "0xE816deE05cf6D0F2a57EB4C489241D8326B5d106", // gitleaks:allow (public contract)
        consistency: "consistent",
        consistency_reason: "both_name_each_other",
        neo_n3: {
          token: "0x57d1761945697a2257be76b756dcc9c19b512ff1", // gitleaks:allow (public contract)
          read: {
            status: "fresh",
            last_attempt_at: "2026-12-02T10:01:00Z",
            last_success_at: "2026-12-02T10:01:00Z",
            as_of: {
              chain: "neo_n3",
              height: 15383750,
              height_kind: "at_least",
            },
          },
          metadata: {
            symbol: "NDMEME",
            decimals: 8,
            read_at: "2026-12-02T10:01:00Z",
          },
          config: {
            counterpart_token: "0xE816deE05cf6D0F2a57EB4C489241D8326B5d106", // gitleaks:allow (public contract)
            deposit_fee: {
              raw: "1000000",
              asset: {
                chain: "neo_n3",
                kind: "nep17",
                contract: "0xd2a4cff31913016155e38e474a2c06d08be276cf",
                symbol: "GAS",
              },
              decimals: 8,
            },
            min_deposit: {
              raw: "1000000000000",
              asset: {
                chain: "neo_n3",
                kind: "nep17",
                contract: "0x57d1761945697a2257be76b756dcc9c19b512ff1",
                symbol: "NDMEME",
              },
              decimals: 8,
            },
            max_deposit: {
              raw: "100000000000000",
              asset: {
                chain: "neo_n3",
                kind: "nep17",
                contract: "0x57d1761945697a2257be76b756dcc9c19b512ff1",
                symbol: "NDMEME",
              },
              decimals: 8,
            },
            max_withdrawals_per_batch: 100,
            decimal_scaling_exponent: 0,
          },
          contract_state: {
            paused: false,
            deposit_state: {
              nonce: 27,
              root: "0x5c744169481efcfcee2650c2f62a8352284f0c78d9c8af0732ae00f100d6bc83",
            },
            withdrawal_state: {
              nonce: 26,
              root: "0x0a0273c570c1df77a78955b4fed5be909c655af0e4abb940ab6a184ac402beaa",
            },
          },
        },
        neo_x: {
          token: "0xE816deE05cf6D0F2a57EB4C489241D8326B5d106", // gitleaks:allow (public contract)
          read: {
            status: "fresh",
            last_attempt_at: "2026-12-02T10:02:00Z",
            last_success_at: "2026-12-02T10:02:00Z",
            as_of: {
              chain: "neo_x",
              height: 8476172,
              height_kind: "block",
            },
          },
          metadata: {
            symbol: "NDMEME",
            decimals: 18,
            read_at: "2026-12-02T10:02:00Z",
          },
          config: {
            counterpart_token: "0x57d1761945697a2257be76b756dcc9c19b512ff1", // gitleaks:allow (public contract)
            withdrawal_fee: {
              raw: "30000000000000000",
              asset: {
                chain: "neo_x",
                kind: "native_coin",
                contract: null,
                symbol: "GAS",
              },
              decimals: 18,
            },
            min_withdrawal: {
              raw: "10000000000000000000000",
              asset: {
                chain: "neo_x",
                kind: "erc20",
                contract: "0xE816deE05cf6D0F2a57EB4C489241D8326B5d106",
                symbol: "NDMEME",
              },
              decimals: 18,
            },
            max_withdrawal: {
              raw: "1000000000000000000000000",
              asset: {
                chain: "neo_x",
                kind: "erc20",
                contract: "0xE816deE05cf6D0F2a57EB4C489241D8326B5d106",
                symbol: "NDMEME",
              },
              decimals: 18,
            },
            max_deposits_per_batch: 100,
            decimal_scaling_exponent: 10,
          },
          contract_state: {
            paused: false,
            deposit_state: {
              nonce: 27,
              root: "0x5c744169481efcfcee2650c2f62a8352284f0c78d9c8af0732ae00f100d6bc83",
            },
            withdrawal_state: {
              nonce: 26,
              root: "0x0a0273c570c1df77a78955b4fed5be909c655af0e4abb940ab6a184ac402beaa",
            },
          },
        },
      },
      {
        neo_n3_token: "0xef4073a0f2b305a38ec4050e4d3d28bc40ea63f5", // gitleaks:allow (public contract)
        neo_x_token: "0xc28736dc83f4fd43d6fb832Fd93c3eE7bB26828f", // gitleaks:allow (public contract)
        consistency: "consistent",
        consistency_reason: "both_name_each_other",
        neo_n3: {
          token: "0xef4073a0f2b305a38ec4050e4d3d28bc40ea63f5", // gitleaks:allow (public contract)
          read: {
            status: "fresh",
            last_attempt_at: "2026-12-02T10:01:00Z",
            last_success_at: "2026-12-02T10:01:00Z",
            as_of: {
              chain: "neo_n3",
              height: 15383750,
              height_kind: "at_least",
            },
          },
          metadata: {
            symbol: "NEO",
            decimals: 0,
            read_at: "2026-12-02T10:01:00Z",
          },
          config: {
            counterpart_token: "0xc28736dc83f4fd43d6fb832Fd93c3eE7bB26828f", // gitleaks:allow (public contract)
            deposit_fee: {
              raw: "1000000",
              asset: {
                chain: "neo_n3",
                kind: "nep17",
                contract: "0xd2a4cff31913016155e38e474a2c06d08be276cf",
                symbol: "GAS",
              },
              decimals: 8,
            },
            min_deposit: {
              raw: "1",
              asset: {
                chain: "neo_n3",
                kind: "nep17",
                contract: "0xef4073a0f2b305a38ec4050e4d3d28bc40ea63f5",
                symbol: "NEO",
              },
              decimals: 0,
            },
            max_deposit: {
              raw: "100000",
              asset: {
                chain: "neo_n3",
                kind: "nep17",
                contract: "0xef4073a0f2b305a38ec4050e4d3d28bc40ea63f5",
                symbol: "NEO",
              },
              decimals: 0,
            },
            max_withdrawals_per_batch: 100,
            decimal_scaling_exponent: 0,
          },
          contract_state: {
            paused: false,
            deposit_state: {
              nonce: 225,
              root: "0x57ae963037f36864bc988212219c9fc4aa571c422dbc661da6a0c8b7161e4199",
            },
            withdrawal_state: {
              nonce: 194,
              root: "0x2c2b887a28b0cf365522447591fae7f368f300dfa05d00e782558ad88957e94c",
            },
          },
        },
        neo_x: {
          token: "0xc28736dc83f4fd43d6fb832Fd93c3eE7bB26828f", // gitleaks:allow (public contract)
          read: {
            status: "fresh",
            last_attempt_at: "2026-12-02T10:02:00Z",
            last_success_at: "2026-12-02T10:02:00Z",
            as_of: {
              chain: "neo_x",
              height: 8476172,
              height_kind: "block",
            },
          },
          metadata: {
            symbol: "NEO",
            decimals: 18,
            read_at: "2026-12-02T10:02:00Z",
          },
          config: {
            counterpart_token: "0xef4073a0f2b305a38ec4050e4d3d28bc40ea63f5", // gitleaks:allow (public contract)
            withdrawal_fee: {
              raw: "30000000000000000",
              asset: {
                chain: "neo_x",
                kind: "native_coin",
                contract: null,
                symbol: "GAS",
              },
              decimals: 18,
            },
            min_withdrawal: {
              raw: "1000000000000000000",
              asset: {
                chain: "neo_x",
                kind: "erc20",
                contract: "0xc28736dc83f4fd43d6fb832Fd93c3eE7bB26828f",
                symbol: "NEO",
              },
              decimals: 18,
            },
            max_withdrawal: {
              raw: "500000000000000000000000",
              asset: {
                chain: "neo_x",
                kind: "erc20",
                contract: "0xc28736dc83f4fd43d6fb832Fd93c3eE7bB26828f",
                symbol: "NEO",
              },
              decimals: 18,
            },
            max_deposits_per_batch: 100,
            decimal_scaling_exponent: 18,
          },
          contract_state: {
            paused: false,
            deposit_state: {
              nonce: 225,
              root: "0x57ae963037f36864bc988212219c9fc4aa571c422dbc661da6a0c8b7161e4199",
            },
            withdrawal_state: {
              nonce: 194,
              root: "0x2c2b887a28b0cf365522447591fae7f368f300dfa05d00e782558ad88957e94c",
            },
          },
        },
      },
    ],
  },
} as const;
